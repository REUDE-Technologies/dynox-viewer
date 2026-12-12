// POST /api/auth/logout
// Destroys server-side session and clears cookie.
import { db } from '../../lib/db.js';
import { parseCookies, clearSessionCookie } from '../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const cookies = parseCookies(req);
  const token = cookies.dynox_session;
  if (token) {
    const session = db.findSession(token);
    if (session) {
      const user = db.findUserById(session.userId);
      db.logActivity({
        userId: session.userId,
        name: user?.name || '',
        email: user?.email || '',
        authMethod: user?.googleSub ? 'google' : 'email',
        event: 'logout',
        ip: req.socket?.remoteAddress || '',
        userAgent: req.headers['user-agent'] || ''
      });
    }
    db.deleteSession(token);
  }

  res.setHeader('Set-Cookie', clearSessionCookie());
  return res.status(200).json({ ok: true });
}

