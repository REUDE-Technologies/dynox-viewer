// GET /api/auth/me
// Returns the currently logged in user and ensures CSRF token is issued, or 401 if unauthenticated.
import { authenticateRequest, sanitizeUser, createCsrfToken, createCsrfCookie } from '../../lib/auth.js';

export default async function handler(req, res) {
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

