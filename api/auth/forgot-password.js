// POST /api/auth/forgot-password
// Generates single-use password reset token (15-30 min expiry).
// Generic response prevents account enumeration.
import { db } from '../../lib/db.js';
import { sendEmail, getClientIp } from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = getClientIp(req);
  const rl = db.checkRateLimit(`forgot_${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  }

  const d = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const email = String(d.email || '').trim().toLowerCase();

  const user = db.findUserByEmail(email);
  if (user) {
    const rawToken = db.createVerificationToken({
      userId: user.id,
      type: 'reset_password',
      expiresInMs: 30 * 60 * 1000 // 30 minutes
    });

    const origin = req.headers.origin || `http://${req.headers.host || 'localhost:3000'}`;
    const resetUrl = `${origin}?resetPassword=${rawToken}`;

    await sendEmail({
      to: email,
      subject: 'Reset your DynoX password',
      text: `Hello ${user.name || 'there'},\n\nA password reset was requested for your account. Reset it here:\n${resetUrl}\n\nThis link expires in 30 minutes.\n\nREUDE Technologies`,
      html: `<div style="font-family:Arial,sans-serif;color:#18222d;">
        <h2 style="color:#e8630a;">Reset your DynoX password</h2>
        <p>A password reset was requested for your DynoX account.</p>
        <p><a href="${resetUrl}" style="background-color:#e8630a;color:#fff;padding:10px 20px;text-decoration:none;border-radius:4px;display:inline-block;">Reset Password</a></p>
        <p style="color:#5b6875;font-size:12px;">Link: ${resetUrl}</p>
        <p>This link expires in 30 minutes. If you did not request this, you can safely ignore this email.</p>
      </div>`
    });
  }

  // Always return generic response to prevent account enumeration
  return res.status(200).json({
    ok: true,
    message: 'If the account exists, we sent a password reset email.'
  });
}

