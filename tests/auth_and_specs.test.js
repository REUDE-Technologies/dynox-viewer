// Automated integration tests for DynoX Master Prompt requirements
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { db } from '../lib/db.js';
import {
  hashPassword,
  comparePassword,
  validatePassword
} from '../lib/auth.js';

test('Password validation enforces min 12 chars and rejects company names', () => {
  assert.match(validatePassword('short'), /at least 12 characters/);
  assert.match(validatePassword('supersecret dynox password'), /company or product names/);
  assert.equal(validatePassword('StrongSecurePassword2026!'), null);
});

test('Password hashing with bcrypt produces verifiable hash', async () => {
  const plain = 'SafePassword1234!';
  const hash = await hashPassword(plain);
  assert.ok(hash.startsWith('$2'));
  const match = await comparePassword(plain, hash);
  assert.equal(match, true);
  const mismatch = await comparePassword('WrongPassword', hash);
  assert.equal(mismatch, false);
});

test('DB user creation and session life cycle', () => {
  const email = `test_${Date.now()}@example.com`;
  const user = db.createUser({
    email,
    passwordHash: 'dummy_hash',
    name: 'Test Engineer',
    organisation: 'REUDE Testing',
    emailVerified: true
  });
  assert.ok(user.id);
  assert.equal(user.email, email);

  const found = db.findUserByEmail(email);
  assert.equal(found.id, user.id);

  const session = db.createSession({ userId: user.id });
  assert.ok(session.token);

  const validSession = db.findSession(session.token);
  assert.equal(validSession.userId, user.id);

  db.deleteSession(session.token);
  assert.equal(db.findSession(session.token), null);
});

test('Activity log monitoring records events and calculates statistics', () => {
  const testEmail = `admin_test_${Date.now()}@reude.tech`;
  db.logActivity({
    name: 'Test Admin',
    email: testEmail,
    authMethod: 'email',
    event: 'login',
    ip: '127.0.0.1'
  });
  db.logActivity({
    name: 'Test Admin',
    email: testEmail,
    authMethod: 'email',
    event: 'specs_downloaded',
    variant: '20kgf',
    ip: '127.0.0.1'
  });

  const logsResult = db.getActivityLogs({ search: testEmail });
  assert.ok(logsResult.logs.length >= 2);
  assert.equal(logsResult.logs[0].event, 'specs_downloaded');
  assert.equal(logsResult.logs[1].event, 'login');
  assert.ok(logsResult.stats.specsDownloads >= 1);
});

test('Specs API validates variant allowlist and enforces auth', async () => {
  const { default: specsHandler } = await import('../api/specs.js');

  // Unauthenticated returns 401
  let statusCode = 0;
  let responseData = null;
  const mockUnauthReq = {
    method: 'GET',
    url: '/api/specs?variant=50kgf',
    headers: {}
  };
  const mockRes = {
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(data) { responseData = data; return this; }
  };

  await specsHandler(mockUnauthReq, mockRes);
  assert.equal(statusCode, 401);

  // Authenticated with invalid variant returns 400
  const sessionUser = db.createUser({ email: 'test_auth@reude.tech', name: 'Tester', emailVerified: true });
  const session = db.createSession({ userId: sessionUser.id });

  const mockInvalidVariantReq = {
    method: 'GET',
    url: '/api/specs?variant=999kgf',
    headers: { cookie: `dynox_session=${session.token}` }
  };
  await specsHandler(mockInvalidVariantReq, mockRes);
  assert.equal(statusCode, 400);

  // Authenticated with valid variant returns 200 and typed data
  const mockValidReq = {
    method: 'GET',
    url: '/api/specs?variant=50kgf',
    headers: { cookie: `dynox_session=${session.token}` }
  };
  await specsHandler(mockValidReq, mockRes);
  assert.equal(statusCode, 200);
  assert.equal(responseData.variant, '50kgf');
  assert.equal(responseData.title, 'Technical Specifications, DYNOX 50 kgf');
  assert.ok(Array.isArray(responseData.measurementRanges));
  assert.ok(Array.isArray(responseData.mechanical));
});

test('RTS Standard 10 has its own specifications and never falls back to another stand', async () => {
  const { default: specsHandler } = await import('../api/specs.js');
  const { toCanonicalVariant } = await import('../specs.js');
  assert.equal(toCanonicalVariant('compact-5'), '5kgf');
  assert.equal(toCanonicalVariant('standard-10'), '10kgf');
  assert.equal(toCanonicalVariant('10kgf'), '10kgf');
  assert.equal(toCanonicalVariant('pro-20'), '20kgf');
  assert.equal(toCanonicalVariant('ultra-50'), '50kgf');

  const user = db.createUser({ email: `standard10_${Date.now()}@example.com`, name: 'Tester', emailVerified: true });
  const session = db.createSession({ userId: user.id });
  for (const variant of ['10kgf', 'standard-10']) {
    let statusCode = 0;
    let body = null;
    const res = {
      setHeader() {},
      status(code) { statusCode = code; return this; },
      json(data) { body = data; return this; }
    };
    await specsHandler({
      method: 'GET',
      url: `/api/specs?variant=${variant}`,
      headers: { cookie: `dynox_session=${session.token}` }
    }, res);
    assert.equal(statusCode, 200);
    assert.equal(body.variant, '10kgf');
  }
});

test('Deployment stays within the 12 functions allowed on the Vercel Hobby plan', () => {
  const functions = fs.readdirSync(new URL('../api/', import.meta.url), { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.js'));
  assert.ok(functions.length <= 12, `${functions.length} functions: ${functions.join(', ')}`);
});

test('Combined auth function answers /me and /logout at their own addresses', async () => {
  const { default: authHandler } = await import('../api/auth/[action].js');
  const call = async (method, url, token) => {
    const reply = {};
    await authHandler({ method, url, headers: token ? { cookie: `dynox_session=${token}` } : {} }, {
      setHeader() {},
      status(code) { reply.status = code; return this; },
      json(data) { reply.body = data; return this; }
    });
    return reply;
  };
  const user = db.createUser({ email: `combined_${Date.now()}@example.com`, name: 'Tester', emailVerified: true });
  const { token } = db.createSession({ userId: user.id });

  assert.equal((await call('GET', '/api/auth/me')).status, 401);
  const signedIn = await call('GET', '/api/auth/me', token);
  assert.equal(signedIn.status, 200);
  assert.equal(signedIn.body.user.id, user.id);
  assert.equal((await call('GET', '/api/auth/logout', token)).status, 405);
  assert.equal((await call('POST', '/api/auth/logout', token)).status, 200);
  assert.equal((await call('GET', '/api/auth/me', token)).status, 401);
  assert.equal((await call('GET', '/api/auth/unknown')).status, 404);
});

test('Admin logs API protects /api/admin/logs with 403 for non-admins', async () => {
  const { default: adminLogsHandler } = await import('../api/admin/logs.js');

  process.env.ADMIN_EMAILS = 'superadmin@reude.tech,chief@reude.tech';
  let statusCode = 0;
  let responseData = null;

  // Regular user gets 403
  const normalUser = db.createUser({ email: 'regular@reude.tech', name: 'Regular User', emailVerified: true });
  const normalSession = db.createSession({ userId: normalUser.id });

  const mockNonAdminReq = {
    method: 'GET',
    url: '/api/admin/logs',
    headers: { cookie: `dynox_session=${normalSession.token}` }
  };
  const mockRes = {
    setHeader() {},
    status(code) { statusCode = code; return this; },
    json(data) { responseData = data; return this; },
    writeHead() {},
    end() {}
  };

  await adminLogsHandler(mockNonAdminReq, mockRes);
  assert.equal(statusCode, 403);

  // Admin user gets 200
  const adminUser = db.createUser({ email: 'superadmin@reude.tech', name: 'Super Admin', emailVerified: true });
  const adminSession = db.createSession({ userId: adminUser.id });

  const mockAdminReq = {
    method: 'GET',
    url: '/api/admin/logs',
    headers: { cookie: `dynox_session=${adminSession.token}` }
  };
  await adminLogsHandler(mockAdminReq, mockRes);
  assert.equal(statusCode, 200);
  assert.ok(Array.isArray(responseData.logs));
  assert.ok(responseData.stats);
});
