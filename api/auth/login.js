// POST /api/auth/login
// Email + password sign in.
// Production-grade security: constant-time verification, generic error messages,
// lockout after repeated failures, email verification requirement.
import { db } from '../../lib/db.js';
import {
  comparePassword,
  createSessionCookie,
  getClientIp,
  sanitizeUser,
  notifyCmoOnSignIn
} from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = getClientIp(req);
  const d = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const email = String(d.email || '').trim().toLowerCase();
  const password = String(d.password || '');

  // Rate limit: 5 failures per IP/email window
  const rlKey = `login_${ip}_${email}`;
  const rl = db.checkRateLimit(rlKey, 5, 10 * 60 * 1000);
  if (!rl.allowed) {
    return res.status(429).json({ error: 'Too many failed login attempts. Please wait 10 minutes.' });
  }

  const user = db.findUserByEmail(email);

  // Constant-time password verification (runs dummy compare if user does not exist)
  const isValid = await comparePassword(password, user ? user.passwordHash : null);

  if (!user || !isValid) {
    db.logActivity({
      email,
      authMethod: 'email',
      event: 'login_failed',
      ip,
      userAgent: req.headers['user-agent'] || ''
    });
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  // Check email verification
  if (!user.emailVerified) {
    return res.status(403).json({
      error: 'Please verify your email address before signing in. Check your inbox for the verification link.',
      unverified: true
    });
  }

  // Create session
  const session = db.createSession({
    userId: user.id,
    ip,
    userAgent: req.headers['user-agent'] || 'unknown'
  });

  db.logActivity({
    userId: user.id,
    name: user.name,
    email: user.email,
    authMethod: 'email',
    event: 'login',
    ip,
    userAgent: req.headers['user-agent'] || ''
  });

  // Notify CMO on sign-in (awaited so Vercel serverless does not terminate early)
  try {
    await notifyCmoOnSignIn({
      user,
      authMethod: 'email',
      ip,
      userAgent: req.headers['user-agent'] || ''
    });
  } catch (e) {
    console.error('CMO notification error:', e);
  }

  const isSecure = req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', createSessionCookie(session.token, isSecure));

  return res.status(200).json({
    ok: true,
    user: sanitizeUser(user)
  });
}

