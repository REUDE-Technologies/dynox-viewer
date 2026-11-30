// GET /api/datasheet/:variant or /api/datasheet?variant=5kgf|20kgf|50kgf
// Serves technical datasheet / manual PDF only to authenticated users.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticateRequest, getClientIp } from '../lib/auth.js';
import { db } from '../lib/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PDF_MAP = {
  '5kgf': 'DynoX-RTS-Compact-5-User-Manual.pdf',
  '20kgf': 'DynoX-RTS-Pro-20-User-Manual.pdf',
  '50kgf': 'DynoX-RTS-Ultra-50-User-Manual.pdf',
  'compact-5': 'DynoX-RTS-Compact-5-User-Manual.pdf',
  'pro-20': 'DynoX-RTS-Pro-20-User-Manual.pdf',
  'ultra-50': 'DynoX-RTS-Ultra-50-User-Manual.pdf'
};

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Enforce session
  const auth = authenticateRequest(req);
  if (!auth) {
    return res.status(401).json({ error: 'Authentication required to download datasheet' });
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  // Extract variant from path or query
  const parts = url.pathname.split('/');
  const pathVariant = parts[parts.length - 1];
  const variant = (pathVariant && pathVariant !== 'datasheet') ? pathVariant : (url.searchParams.get('variant') || url.searchParams.get('model') || '5kgf');

  const filename = PDF_MAP[variant];
  if (!filename) {
    return res.status(400).json({ error: `Invalid variant '${variant}'. Must be 5kgf, 20kgf, or 50kgf.` });
  }

  const filePath = path.resolve(__dirname, '..', 'manuals', filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Datasheet file not found on server' });
  }

  // Log activity
  db.logActivity({
    userId: auth.user.id,
    name: auth.user.name,
    email: auth.user.email,
    authMethod: auth.user.googleSub ? 'google' : 'email',
    event: 'specs_downloaded',
    variant,
    ip: getClientIp(req),
    userAgent: req.headers['user-agent'] || ''
  });

  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Length': stat.size,
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'private, no-cache, no-store, must-revalidate'
  });

  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
}
