// POST /api/auth/reset-password
// Consumes password reset token, updates password with bcrypt hash, and invalidates all existing sessions.
import { db } from '../../lib/db.js';
import { hashPassword, validatePassword, createSessionCookie, sanitizeUser } from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const d = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const token = String(d.token || '').trim();
  const newPassword = String(d.password || '');

  if (!token) {
    return res.status(400).json({ error: 'Reset token is required' });
  }

  const record = db.consumeVerificationToken(token, 'reset_password');
  if (!record) {
    return res.status(400).json({ error: 'Invalid or expired reset token' });
  }

  const user = db.findUserById(record.userId);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const pwErr = validatePassword(newPassword, user.email);
  if (pwErr) {
    return res.status(400).json({ error: pwErr });
  }

  const passwordHash = await hashPassword(newPassword);
  db.updateUser(user.id, { passwordHash });

  // Invalidate all existing sessions on password reset (log out everywhere)
  db.deleteUserSessions(user.id);

  // Issue fresh session
  const session = db.createSession({
    userId: user.id,
    ip: req.socket?.remoteAddress || '127.0.0.1',
    userAgent: req.headers['user-agent'] || 'unknown'
  });

  const isSecure = req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', createSessionCookie(session.token, isSecure));

  return res.status(200).json({
    ok: true,
    message: 'Password successfully reset.',
    user: sanitizeUser(user)
  });
}

