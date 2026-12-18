// Lightweight file-based persistent database for accounts, sessions, and verification tokens.
// Suitable for local development and serverless environments (stored in .data/db.json).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// On Vercel serverless, writeable directory is /tmp, locally it's .data
const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', '.data')
  : path.resolve(__dirname, '..', '.data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const CSV_FILE = path.join(DATA_DIR, 'activity_logs.csv');

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    // If running on Vercel and bundled .data/db.json exists, seed /tmp with it
    const localDbPath = path.resolve(__dirname, '..', '.data', 'db.json');
    if (process.env.VERCEL && fs.existsSync(localDbPath)) {
      try {
        fs.copyFileSync(localDbPath, DB_FILE);
      } catch (e) {
        console.warn('Could not copy bundled db.json to /tmp:', e);
      }
    }
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = {
      users: [],
      sessions: [],
      tokens: [],
      rateLimits: {},
      activityLogs: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
  }
  if (!fs.existsSync(CSV_FILE)) {
    const localCsvPath = path.resolve(__dirname, '..', '.data', 'activity_logs.csv');
    if (process.env.VERCEL && fs.existsSync(localCsvPath)) {
      try {
        fs.copyFileSync(localCsvPath, CSV_FILE);
      } catch (e) {
        console.warn('Could not copy bundled activity_logs.csv to /tmp:', e);
      }
    }
  }
  if (!fs.existsSync(CSV_FILE)) {
    const headers = 'id,timestamp,userId,name,email,authMethod,event,variant,ip,userAgent\n';
    fs.writeFileSync(CSV_FILE, headers, 'utf-8');
  }
}

function readDb() {
  ensureDb();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed reading DB, re-initializing:', err);
    return { users: [], sessions: [], tokens: [], rateLimits: {} };
  }
}

function writeDb(data) {
  ensureDb();
  const tmp = `${DB_FILE}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, DB_FILE);
}

export const db = {
  findUserByEmail(email) {
    const data = readDb();
    const normalized = String(email || '').trim().toLowerCase();
    return data.users.find((u) => u.email.toLowerCase() === normalized) || null;
  },

  findUserById(id) {
    const data = readDb();
    return data.users.find((u) => u.id === id) || null;
  },

  findUserByGoogleSub(sub) {
    const data = readDb();
    return data.users.find((u) => u.googleSub === sub) || null;
  },

  createUser({ email, passwordHash, name, organisation, emailVerified = false, googleSub = null }) {
    const data = readDb();
    const user = {
      id: crypto.randomUUID(),
      email: String(email).trim().toLowerCase(),
      name: String(name || '').trim(),
      organisation: String(organisation || '').trim(),
      passwordHash: passwordHash || null,
      emailVerified: !!emailVerified,
      googleSub: googleSub || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    data.users.push(user);
    writeDb(data);
    return user;
  },

  updateUser(id, updates) {
    const data = readDb();
    const idx = data.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    data.users[idx] = {
      ...data.users[idx],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    writeDb(data);
    return data.users[idx];
  },

  createSession({ userId, ip, userAgent }) {
    const data = readDb();
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const session = {
      id: crypto.randomUUID(),
      token,
      userId,
      ip: ip || 'unknown',
      userAgent: userAgent || 'unknown',
      createdAt: now,
      lastActiveAt: now,
      // 30 min idle timeout, 14 days absolute
      idleExpiresAt: now + 30 * 60 * 1000,
      absoluteExpiresAt: now + 14 * 24 * 60 * 60 * 1000
    };
    data.sessions.push(session);
    writeDb(data);
    return session;
  },

  findSession(token) {
    if (!token) return null;
    const data = readDb();
    const now = Date.now();
    const session = data.sessions.find((s) => s.token === token);
    if (!session) return null;
    if (now > session.idleExpiresAt || now > session.absoluteExpiresAt) {
      this.deleteSession(token);
      return null;
    }
    // Refresh idle expiration
    session.lastActiveAt = now;
    session.idleExpiresAt = now + 30 * 60 * 1000;
    writeDb(data);
    return session;
  },

  deleteSession(token) {
    const data = readDb();
    data.sessions = data.sessions.filter((s) => s.token !== token);
    writeDb(data);
  },

  deleteUserSessions(userId) {
    const data = readDb();
    data.sessions = data.sessions.filter((s) => s.userId !== userId);
    writeDb(data);
  },

  // Single-use tokens for email verification & password resets
  createVerificationToken({ userId, type, expiresInMs = 24 * 60 * 60 * 1000 }) {
    const data = readDb();
    const rawToken = crypto.randomBytes(32).toString('hex');
    // Store hashed token (SHA-256) in DB
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    const tokenRecord = {
      id: crypto.randomUUID(),
      userId,
      type, // 'verify_email' | 'reset_password'
      tokenHash: hashedToken,
      expiresAt: Date.now() + expiresInMs,
      used: false
    };
    data.tokens.push(tokenRecord);
    writeDb(data);
    return rawToken;
  },

  consumeVerificationToken(rawToken, type) {
    const data = readDb();
    const hashed = crypto.createHash('sha256').update(rawToken).digest('hex');
    const now = Date.now();
    const record = data.tokens.find((t) => t.tokenHash === hashed && t.type === type && !t.used && t.expiresAt > now);
    if (!record) return null;
    record.used = true;
    writeDb(data);
    return record;
  },

  logActivity({ userId = null, name = '', email = '', authMethod = 'email', event, variant = null, ip = '', userAgent = '' }) {
    const data = readDb();
    if (!Array.isArray(data.activityLogs)) data.activityLogs = [];
    const logEntry = {
      id: crypto.randomUUID(),
      userId,
      name: String(name || ''),
      email: String(email || ''),
      authMethod: String(authMethod || 'email'),
      event: String(event || ''),
      variant: variant ? String(variant) : null,
      timestamp: new Date().toISOString(),
      ip: String(ip || ''),
      userAgent: String(userAgent || '')
    };
    data.activityLogs.unshift(logEntry);
    if (data.activityLogs.length > 5000) data.activityLogs.length = 5000;
    writeDb(data);

    // Append to CSV file continuously
    this.appendActivityToCsv(logEntry);

    return logEntry;
  },

  appendActivityToCsv(entry) {
    try {
      ensureDb();
      const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const fields = [
        entry.id,
        entry.timestamp,
        entry.userId,
        entry.name,
        entry.email,
        entry.authMethod,
        entry.event,
        entry.variant,
        entry.ip,
        entry.userAgent
      ];
      const line = fields.map(escapeCsv).join(',') + '\n';
      fs.appendFileSync(CSV_FILE, line, 'utf-8');
    } catch (err) {
      console.error('Failed to append activity to CSV:', err);
    }
  },

  getActivityCsvPath() {
    ensureDb();
    return CSV_FILE;
  },

  getActivityLogs({ search = '', event = '', variant = '', dateFrom = '', dateTo = '', limit = 50, page = 1 } = {}) {
    const data = readDb();
    let logs = Array.isArray(data.activityLogs) ? [...data.activityLogs] : [];

    if (search) {
      const q = search.toLowerCase();
      logs = logs.filter((l) =>
        (l.name && l.name.toLowerCase().includes(q)) ||
        (l.email && l.email.toLowerCase().includes(q)) ||
        (l.ip && l.ip.includes(q))
      );
    }
    if (event) logs = logs.filter((l) => l.event === event);
    if (variant) logs = logs.filter((l) => l.variant === variant);
    if (dateFrom) {
      const from = new Date(dateFrom).getTime();
      logs = logs.filter((l) => new Date(l.timestamp).getTime() >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo).getTime();
      logs = logs.filter((l) => new Date(l.timestamp).getTime() <= to);
    }

    const total = logs.length;
    const startIndex = (page - 1) * limit;
    const paginated = logs.slice(startIndex, startIndex + limit);

    // Summary statistics
    const totalUsers = (data.users || []).length;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    const signedInToday = new Set(
      (data.activityLogs || [])
        .filter((l) => l.event === 'login' && new Date(l.timestamp).getTime() >= todayMs)
        .map((l) => l.email || l.userId)
    ).size;

    const specsDownloads = (data.activityLogs || [])
      .filter((l) => l.event === 'specs_downloaded').length;

    // Currently signed in: sessions active in the last 30 minutes
    const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;
    const activeSessions = (data.sessions || []).filter((s) => s.lastActiveAt >= thirtyMinsAgo);
    const activeUserIds = new Set(activeSessions.map((s) => s.userId));
    const activeUsersList = Array.from(activeUserIds).map((uid) => {
      const u = (data.users || []).find((usr) => usr.id === uid);
      return u ? { id: u.id, name: u.name, email: u.email } : { id: uid, name: 'User', email: '' };
    });

    return {
      logs: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      stats: {
        totalUsers,
        signedInToday,
        specsDownloads,
        activeNowCount: activeUsersList.length,
        activeNow: activeUsersList
      }
    };
  },

  // Sliding window rate limiter
  checkRateLimit(key, limit, windowMs) {
    const data = readDb();
    const now = Date.now();
    const entry = data.rateLimits[key] || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 1;
      entry.resetAt = now + windowMs;
    } else {
      entry.count += 1;
    }
    data.rateLimits[key] = entry;
    writeDb(data);
    return {
      allowed: entry.count <= limit,
      remaining: Math.max(0, limit - entry.count),
      resetAt: entry.resetAt
    };
  }
};

