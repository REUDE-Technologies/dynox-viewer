// GET /api/auth/google
// Initiates Google OpenID Connect Authorization Code flow with PKCE, state & nonce.
import crypto from 'node:crypto';
import cookie from 'cookie';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({
      error: 'Google Sign-In is not configured. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'
    });
  }

  const returnTo = req.query?.returnTo || new URL(req.url, 'http://localhost').searchParams.get('returnTo') || '';
  const variant = req.query?.variant || new URL(req.url, 'http://localhost').searchParams.get('variant') || '';

  // Generate cryptographic state (CSRF), nonce (replay protection), and PKCE code_verifier
  const stateObj = {
    csrf: crypto.randomBytes(20).toString('hex'),
    returnTo,
    variant
  };
  const state = Buffer.from(JSON.stringify(stateObj)).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  const host = req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || (host.startsWith('localhost') ? 'http' : 'https');
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${proto}://${host}/api/auth/google/callback`;

  // Store state, nonce, and codeVerifier in short-lived HttpOnly cookies
  const isSecure = proto === 'https';
  const cookieOpts = { httpOnly: true, secure: isSecure, sameSite: 'lax', path: '/', maxAge: 600 };
  const cookies = [
    cookie.serialize('g_state', state, cookieOpts),
    cookie.serialize('g_nonce', nonce, cookieOpts),
    cookie.serialize('g_verifier', codeVerifier, cookieOpts)
  ];

  res.setHeader('Set-Cookie', cookies);

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', nonce);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('prompt', 'select_account');

  res.writeHead(302, { Location: authUrl.toString() });
  res.end();
}
