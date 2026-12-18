// GET /api/auth/google/callback
// Handles Google OAuth callback, verifies state, nonce, PKCE, exchanges code for tokens,
// and verifies Google ID token.
import cookie from 'cookie';
import { db } from '../../../lib/db.js';
import { parseCookies, createSessionCookie, getClientIp, notifyCmoOnSignIn } from '../../../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.status(503).send('Google credentials are not configured.');
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost:3000'}`);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    return res.redirect(`/?authError=${encodeURIComponent(error)}`);
  }

  const cookies = parseCookies(req);
  const savedState = cookies.g_state;
  const savedNonce = cookies.g_nonce;
  const codeVerifier = cookies.g_verifier;

  // Clear temp cookies
  const clearOpts = { httpOnly: true, path: '/', maxAge: 0 };
  const clearCookies = [
    cookie.serialize('g_state', '', clearOpts),
    cookie.serialize('g_nonce', '', clearOpts),
    cookie.serialize('g_verifier', '', clearOpts)
  ];

  let statePayload = {};
  try {
    statePayload = JSON.parse(Buffer.from(state, 'base64url').toString('utf-8'));
  } catch {
    statePayload = { csrf: state };
  }

  if (!state || state !== savedState || !code || !codeVerifier) {
    res.setHeader('Set-Cookie', clearCookies);
    return res.status(400).send('OAuth state verification failed. Possible CSRF attempt.');
  }

  const host = req.headers.host || 'localhost:3000';
  const proto = req.headers['x-forwarded-proto'] || (host.startsWith('localhost') ? 'http' : 'https');
  const redirectUri = process.env.GOOGLE_REDIRECT_URI || `${proto}://${host}/api/auth/google/callback`;

  try {
    // Exchange auth code with PKCE code_verifier
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.id_token) {
      console.error('Google token exchange error:', tokenData);
      res.setHeader('Set-Cookie', clearCookies);
      return res.redirect('/?authError=token_exchange_failed');
    }

    // Verify ID token with Google's tokeninfo endpoint (validates signature, aud, iss, exp)
    const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${tokenData.id_token}`);
    const claims = await verifyRes.json();

    if (
      !verifyRes.ok ||
      claims.aud !== clientId ||
      !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
      claims.nonce !== savedNonce ||
      claims.email_verified !== 'true' && claims.email_verified !== true
    ) {
      console.error('Google token verification failed:', claims);
      res.setHeader('Set-Cookie', clearCookies);
      return res.redirect('/?authError=token_verification_failed');
    }

    const googleSub = claims.sub;
    const email = claims.email.toLowerCase();
    const name = claims.name || claims.given_name || 'User';

    // Account lookup / linking
    let user = db.findUserByGoogleSub(googleSub);
    if (!user) {
      // Check if user with this email already exists
      const existing = db.findUserByEmail(email);
      if (existing) {
        // Link Google account to existing user with verified email
        user = db.updateUser(existing.id, { googleSub, emailVerified: true });
      } else {
        user = db.createUser({
          email,
          name,
          organisation: '',
          emailVerified: true,
          googleSub
        });
      }
    }

    // Create session
    const session = db.createSession({
      userId: user.id,
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'] || 'unknown'
    });

    db.logActivity({
      userId: user.id,
      name: user.name,
      email: user.email,
      authMethod: 'google',
      event: 'login',
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'] || ''
    });

    // Notify CMO on sign-in (awaited so Vercel serverless does not terminate early)
    try {
      await notifyCmoOnSignIn({
        user,
        authMethod: 'google',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'] || ''
      });
    } catch (e) {
      console.error('CMO notification error:', e);
    }

    const isSecure = proto === 'https';
    const allCookies = [
      ...clearCookies,
      createSessionCookie(session.token, isSecure)
    ];

    res.setHeader('Set-Cookie', allCookies);

    const redirectParams = new URLSearchParams();
    redirectParams.set('login', 'success');
    if (statePayload.returnTo) redirectParams.set('returnTo', statePayload.returnTo);
    if (statePayload.variant) redirectParams.set('variant', statePayload.variant);

    return res.redirect(`/?${redirectParams.toString()}`);
  } catch (err) {
    console.error('Google callback error:', err);
    res.setHeader('Set-Cookie', clearCookies);
    return res.redirect('/?authError=server_error');
  }
}
