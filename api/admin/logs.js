// GET /api/admin/logs
// Protected endpoint for admin activity monitoring.
// Checks if the authenticated user's email is present in ADMIN_EMAILS (from .env).
// Returns 403 Forbidden for non-admins. Supports filtering, pagination, and CSV export.
import fs from 'node:fs';
import { authenticateRequest } from '../../lib/auth.js';
import { db } from '../../lib/db.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // 1. Authenticate request
  const auth = authenticateRequest(req);
  if (!auth) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  // 2. Check ADMIN_EMAILS allowlist
  const adminEmailsRaw = process.env.ADMIN_EMAILS || '';
  const adminEmails = adminEmailsRaw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const userEmail = (auth.user.email || '').toLowerCase();
  const isAdmin = adminEmails.includes(userEmail);

  if (!isAdmin) {
    return res.status(403).json({ error: 'Forbidden: Admin access required' });
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const search = url.searchParams.get('search') || '';
  const event = url.searchParams.get('event') || '';
  const variant = url.searchParams.get('variant') || '';
  const dateFrom = url.searchParams.get('dateFrom') || '';
  const dateTo = url.searchParams.get('dateTo') || '';
  const format = url.searchParams.get('format') || 'json';
  const page = parseInt(url.searchParams.get('page') || '1', 10);
  const limit = parseInt(url.searchParams.get('limit') || '50', 10);

  const result = db.getActivityLogs({
    search,
    event,
    variant,
    dateFrom,
    dateTo,
    page: format === 'csv' ? 1 : page,
    limit: format === 'csv' ? 10000 : limit
  });

  // Handle CSV export (live streaming from continuous activity CSV or current query)
  if (format === 'csv') {
    if (!search && !event && !variant && !dateFrom && !dateTo && fs.existsSync(db.getActivityCsvPath())) {
      try {
        const stream = fs.createReadStream(db.getActivityCsvPath());
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="dynox-activity-logs-${new Date().toISOString().slice(0, 10)}.csv"`
        });
        return stream.pipe(res);
      } catch (err) {
        console.error('Failed streaming CSV file:', err);
      }
    }

    const headers = ['id', 'timestamp', 'userId', 'name', 'email', 'authMethod', 'event', 'variant', 'ip', 'userAgent'];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    let csvContent = headers.join(',') + '\n';
    for (const row of result.logs) {
      csvContent += headers.map((h) => escapeCsv(row[h])).join(',') + '\n';
    }

    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="dynox-activity-logs-${new Date().toISOString().slice(0, 10)}.csv"`
    });
    return res.end(csvContent);
  }

  return res.status(200).json(result);
}

