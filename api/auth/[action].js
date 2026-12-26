// GET  /api/auth/me      returns the signed-in user and issues a CSRF token, or 401 when signed out.
// POST /api/auth/logout  destroys the server-side session and clears the cookie.
//
// Both live in one file because Vercel's Hobby plan allows at most 12 functions per deployment and every
// file in api/ counts as one. Vercel sends /api/auth/<action> here only when there is no file of that name.
import { db } from '../../lib/db.js';
import {
  authenticateRequest,
  clearSessionCookie,
  createCsrfCookie,
  createCsrfToken,
  parseCookies,
  sanitizeUser
} from '../../lib/auth.js';

function me(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Ensure CSRF cookie exists
  const isSecure = req.headers['x-forwarded-proto'] === 'https';
  const csrf = createCsrfToken();
  res.setHeader('Set-Cookie', createCsrfCookie(csrf, isSecure));

  const auth = authenticateRequest(req);
  if (!auth) {
    return res.status(401).json({ authenticated: false, csrfToken: csrf });
  }

  return res.status(200).json({
    authenticated: true,
    user: sanitizeUser(auth.user),
    csrfToken: csrf
  });
}

function logout(req, res) {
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

const ACTIONS = new Map([['me', me], ['logout', logout]]);

export default async function handler(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const action = ACTIONS.get(pathname.split('/').pop()) || ACTIONS.get(req.query?.action);
  if (!action) return res.status(404).json({ error: `API route not found: ${pathname}` });
  return action(req, res);
}
