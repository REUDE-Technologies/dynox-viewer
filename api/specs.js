// GET /api/specs?variant=5kgf|10kgf|20kgf|50kgf
// Strictly gates specification data to authenticated sessions.
// Validates variant against allowlist (5kgf, 10kgf, 20kgf, 50kgf) and returns 400 for anything else.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticateRequest, getClientIp } from '../lib/auth.js';
import { db } from '../lib/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SPECS_PATH = path.resolve(__dirname, '..', 'data', 'specs.json');

const ALLOWED_VARIANTS = ['5kgf', '10kgf', '20kgf', '50kgf'];

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // 1. Enforce authentication on server side
  const auth = authenticateRequest(req);
  if (!auth) {
    return res.status(401).json({ error: 'Authentication required to access technical specifications' });
  }

  // 2. Extract and validate variant
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let variant = url.searchParams.get('variant') || url.searchParams.get('model');

  // Support mapping if model ids (compact-5, standard-10, pro-20, ultra-50) are passed
  if (variant === 'compact-5') variant = '5kgf';
  if (variant === 'standard-10') variant = '10kgf';
  if (variant === 'pro-20') variant = '20kgf';
  if (variant === 'ultra-50') variant = '50kgf';

  if (!variant || !ALLOWED_VARIANTS.includes(variant)) {
    return res.status(400).json({
      error: `Invalid variant '${variant}'. Must be one of: ${ALLOWED_VARIANTS.join(', ')}`
    });
  }

  try {
    const rawData = fs.readFileSync(SPECS_PATH, 'utf-8');
    const allSpecs = JSON.parse(rawData);

    const modelSpec = allSpecs[variant];
    if (!modelSpec) {
      return res.status(404).json({ error: `Specifications not found for '${variant}'` });
    }

    // Log activity
    db.logActivity({
      userId: auth.user.id,
      name: auth.user.name,
      email: auth.user.email,
      authMethod: auth.user.googleSub ? 'google' : 'email',
      event: 'specs_opened',
      variant,
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'] || ''
    });

    return res.status(200).json(modelSpec);
  } catch (err) {
    console.error('Failed reading specifications:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
