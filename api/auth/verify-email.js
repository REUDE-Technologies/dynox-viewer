// POST /api/auth/verify-email
// Consumes single-use token and marks account as verified.
import { db } from '../../lib/db.js';
import { createSessionCookie, sanitizeUser, getClientIp, notifyCmoOnSignIn } from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const d = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const token = String(d.token || '').trim();

  if (!token) {
    return res.status(400).json({ error: 'Verification token is required' });
  }

  const record = db.consumeVerificationToken(token, 'verify_email');
  if (!record) {
    return res.status(400).json({ error: 'Invalid or expired verification token' });
  }

  const user = db.updateUser(record.userId, { emailVerified: true });
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  // Auto-login upon successful email verification
  const ip = getClientIp(req);
  const userAgent = req.headers['user-agent'] || 'unknown';
  const session = db.createSession({
    userId: user.id,
    ip,
    userAgent
  });

  db.logActivity({
    userId: user.id,
    name: user.name,
    email: user.email,
    authMethod: 'email',
    event: 'login',
    ip,
    userAgent
  });

  try {
    await notifyCmoOnSignIn({ user, authMethod: 'email', ip, userAgent });
  } catch (e) {
    console.error('CMO notification error:', e);
  }

  const isSecure = req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', createSessionCookie(session.token, isSecure));

  return res.status(200).json({
    ok: true,
    message: 'Email successfully verified!',
    user: sanitizeUser(user)
  });
}

