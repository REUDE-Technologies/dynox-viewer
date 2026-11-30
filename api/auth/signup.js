// POST /api/auth/signup
// Register with email, password, name, organisation.
// Sends verification email with single-use expiring token.
import { db } from '../../lib/db.js';
import {
  hashPassword,
  validatePassword,
  validateCsrf,
  getClientIp,
  sendEmail,
  sanitizeUser
} from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Rate limit signups: max 5 per IP per 15 minutes
  const ip = getClientIp(req);
  const rl = db.checkRateLimit(`signup_${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return res.status(429).json({ error: 'Too many signup attempts. Please try again later.' });
  }

  const d = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const email = String(d.email || '').trim().toLowerCase();
  const password = String(d.password || '');
  const name = String(d.name || '').trim();
  const organisation = String(d.organisation || '').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'A valid email address is required' });
  }
  if (!name) {
    return res.status(400).json({ error: 'Name is required' });
  }

  const pwErr = validatePassword(password, email);
  if (pwErr) {
    return res.status(400).json({ error: pwErr });
  }

  const existing = db.findUserByEmail(email);
  if (existing) {
    // Avoid user enumeration: return success message telling user to check email
    return res.status(200).json({
      ok: true,
      message: 'If an account does not already exist, a verification link has been sent to your email.'
    });
  }

  const passwordHash = await hashPassword(password);
  const user = db.createUser({
    email,
    passwordHash,
    name,
    organisation,
    emailVerified: false
  });

  const rawToken = db.createVerificationToken({
    userId: user.id,
    type: 'verify_email',
    expiresInMs: 24 * 60 * 60 * 1000 // 24 hours
  });

  const origin = req.headers.origin || `http://${req.headers.host || 'localhost:3000'}`;
  const verifyUrl = `${origin}?verifyEmail=${rawToken}`;

  await sendEmail({
    to: email,
    subject: 'Verify your DynoX account',
    text: `Hello ${name},\n\nPlease verify your email by clicking the link below:\n${verifyUrl}\n\nThis link will expire in 24 hours.\n\nREUDE Technologies`,
    html: `<div style="font-family:Arial,sans-serif;color:#18222d;">
      <h2 style="color:#e8630a;">Verify your DynoX account</h2>
      <p>Hello ${name},</p>
      <p>Thank you for registering on the DynoX platform. Please click the button below to verify your email address:</p>
      <p><a href="${verifyUrl}" style="background-color:#e8630a;color:#fff;padding:10px 20px;text-decoration:none;border-radius:4px;display:inline-block;">Verify Email</a></p>
      <p style="color:#5b6875;font-size:12px;">Link: ${verifyUrl}</p>
      <p>This link expires in 24 hours.</p>
    </div>`
  });

  db.logActivity({
    userId: user.id,
    name,
    email,
    authMethod: 'email',
    event: 'signup',
    ip,
    userAgent: req.headers['user-agent'] || ''
  });

  return res.status(200).json({
    ok: true,
    message: 'Account created! Please check your email to verify your account before logging in.'
  });
}

