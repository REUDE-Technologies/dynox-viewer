// Authentication helpers: password hashing, session cookies, CSRF protection, and email delivery.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import cookie from 'cookie';
import nodemailer from 'nodemailer';
import { db } from './db.js';

const BCRYPT_ROUNDS = 12; // cost >= 12 as per specification
const SESSION_COOKIE_NAME = 'dynox_session';
const CSRF_COOKIE_NAME = 'dynox_csrf';

export function getClientIp(req) {
  return (
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    '127.0.0.1'
  );
}

// Password hashing using bcrypt cost >= 12
export async function hashPassword(plainText) {
  return bcrypt.hash(plainText, BCRYPT_ROUNDS);
}

export async function comparePassword(plainText, hash) {
  if (!hash) {
    // Constant time dummy compare to prevent timing attack enumeration
    await bcrypt.hash('dummy_password_timing_pad', BCRYPT_ROUNDS);
    return false;
  }
  return bcrypt.compare(plainText, hash);
}

// Password policy validator: min 12, max 128, disallow obvious passwords
export function validatePassword(password, email = '') {
  if (typeof password !== 'string') return 'Password must be a string';
  if (password.length < 12) return 'Password must be at least 12 characters';
  if (password.length > 128) return 'Password cannot exceed 128 characters';

  const lower = password.toLowerCase();
  if (lower.includes('dynox') || lower.includes('reude')) {
    return 'Password cannot contain company or product names';
  }
  if (email && email.includes('@')) {
    const userPart = email.split('@')[0].toLowerCase();
    if (userPart.length >= 3 && lower.includes(userPart)) {
      return 'Password cannot contain your email username';
    }
  }
  return null;
}

// Parses cookies from IncomingMessage
export function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  return cookie.parse(header);
}

// Creates session cookie with flags: HttpOnly; Secure (in prod); SameSite=Lax; Path=/
export function createSessionCookie(token, isSecure = false) {
  return cookie.serialize(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: 14 * 24 * 60 * 60 // 14 days
  });
}

export function clearSessionCookie() {
  return cookie.serialize(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    path: '/',
    maxAge: 0
  });
}

// CSRF Token generation & verification
export function createCsrfToken() {
  return crypto.randomBytes(24).toString('hex');
}

export function createCsrfCookie(csrfToken, isSecure = false) {
  return cookie.serialize(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false, // Accessible by JavaScript client to send in X-CSRF-Token header
    secure: isSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: 14 * 24 * 60 * 60
  });
}

// Middleware helper to authenticate request
export function authenticateRequest(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const session = db.findSession(token);
  if (!session) return null;

  const user = db.findUserById(session.userId);
  if (!user) return null;

  return { session, user };
}

// Validate CSRF token on state-changing methods (POST, PUT, DELETE)
export function validateCsrf(req) {
  // Safe methods don't require CSRF
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;

  const cookies = parseCookies(req);
  const cookieCsrf = cookies[CSRF_COOKIE_NAME];
  const headerCsrf = req.headers['x-csrf-token'];

  if (!cookieCsrf || !headerCsrf) return false;
  return crypto.timingSafeEqual(Buffer.from(cookieCsrf), Buffer.from(headerCsrf));
}

// Check if email is in ADMIN_EMAILS allowlist
export function isAdminEmail(email) {
  const adminEmailsRaw = process.env.ADMIN_EMAILS || '';
  const adminEmails = adminEmailsRaw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(String(email || '').trim().toLowerCase());
}

// Safe user object serializer (strips passwordHash, etc.)
export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    organisation: user.organisation,
    emailVerified: user.emailVerified,
    isGoogle: !!user.googleSub,
    isAdmin: isAdminEmail(user.email)
  };
}

// Notification to CMO when a sign-in occurs
const CMO_EMAIL = 'cmo_ira@reude.tech';

export async function notifyCmoOnSignIn({ user, authMethod = 'email', ip = '', userAgent = '' }) {
  try {
    const timestamp = new Date().toISOString();
    const escCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvRow = [timestamp, user.id || '', user.name || '', user.email || '', authMethod, 'login', ip || '', userAgent || '']
      .map(escCsv)
      .join(',');
    const subject = `[DynoX Alert] New Sign-In: ${user.name || 'User'} (${user.email})`;
    const text = `A user has signed in to DynoX.\n\nUser: ${user.name || 'N/A'}\nEmail: ${user.email}\nMethod: ${authMethod}\nIP: ${ip}\nTime: ${timestamp}\nUser Agent: ${userAgent}\n\nCSV Row:\n${csvRow}\n\nREUDE Technologies Admin`;
    const html = `
      <div style="font-family:Arial,sans-serif;color:#18222d;max-width:600px;border:1px solid #e2e8f0;border-radius:8px;padding:20px;">
        <h3 style="color:#e8630a;margin-top:0;">DynoX Sign-In Notification</h3>
        <p>A sign-in was just recorded on the DynoX platform.</p>
        <table cellpadding="6" style="border-collapse:collapse;width:100%;font-size:14px;">
          <tr><td style="color:#64748b;border-bottom:1px solid #f1f5f9;width:120px;"><strong>Name</strong></td><td style="border-bottom:1px solid #f1f5f9;">${user.name || 'N/A'}</td></tr>
          <tr><td style="color:#64748b;border-bottom:1px solid #f1f5f9;"><strong>Email</strong></td><td style="border-bottom:1px solid #f1f5f9;">${user.email}</td></tr>
          <tr><td style="color:#64748b;border-bottom:1px solid #f1f5f9;"><strong>Method</strong></td><td style="border-bottom:1px solid #f1f5f9;">${authMethod}</td></tr>
          <tr><td style="color:#64748b;border-bottom:1px solid #f1f5f9;"><strong>IP Address</strong></td><td style="border-bottom:1px solid #f1f5f9;">${ip || 'unknown'}</td></tr>
          <tr><td style="color:#64748b;border-bottom:1px solid #f1f5f9;"><strong>Time (UTC)</strong></td><td style="border-bottom:1px solid #f1f5f9;">${timestamp}</td></tr>
          <tr><td style="color:#64748b;border-bottom:1px solid #f1f5f9;"><strong>User Agent</strong></td><td style="border-bottom:1px solid #f1f5f9;font-size:12px;color:#475569;">${userAgent || 'unknown'}</td></tr>
        </table>
        <p style="margin-top:14px;font-size:12px;color:#475569;"><strong>CSV Log Entry:</strong><br><code style="word-break:break-all;">${csvRow}</code></p>
        <p style="margin-top:20px;font-size:12px;color:#94a3b8;">This is an automated administrative notification sent to ${CMO_EMAIL}.</p>
      </div>
    `;

    await sendEmail({
      to: CMO_EMAIL,
      subject,
      text,
      html
    });
  } catch (err) {
    console.error('Failed to send CMO sign-in notification email:', err);
  }
}

// Email sender using nodemailer or console fallback in local dev
export async function sendEmail({ to, subject, text, html }) {
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    return transport.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html
    });
  } else {
    // Development fallback: log email link to console
    console.log(`\n================= [DEV EMAIL to ${to}] =================`);
    console.log(`Subject: ${subject}`);
    console.log(`Text: ${text}`);
    console.log(`==========================================================\n`);
    return { dev: true };
  }
}
