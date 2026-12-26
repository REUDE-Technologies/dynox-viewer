// High-performance Express server for DynoX viewer
// Efficiently streams 3D models (.glb), static assets, and handles /api/* routes.
import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;

const app = express();

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

// Compress textual responses, bypass compression for binary 3D models (already compressed)
app.use(compression({
  filter: (req, res) => {
    if (req.url.endsWith('.glb')) return false;
    return compression.filter(req, res);
  }
}));

// Body parser for JSON
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// API handler middleware: routes to api/*.js
app.all(/^\/api(\/.*)?$/, async (req, res) => {
  const pathname = req.path;
  try {
    let handlerPath = path.join(__dirname, `${pathname}.js`);
    if (!fs.existsSync(handlerPath)) {
      handlerPath = path.join(__dirname, pathname, 'index.js');
    }
    if (!fs.existsSync(handlerPath)) {
      // Same rule as Vercel: api/auth/[action].js answers /api/auth/<action>.
      handlerPath = path.join(__dirname, path.dirname(pathname), '[action].js');
    }

    if (fs.existsSync(handlerPath)) {
      const mod = await import(`file://${handlerPath}?t=${Date.now()}`);
      if (typeof mod.default === 'function') {
        return await mod.default(req, res);
      }
    }

    return res.status(404).json({ error: `API route not found: ${pathname}` });
  } catch (err) {
    console.error(`API Error on ${pathname}:`, err);
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

// Serve static assets with proper caching and streaming
app.use(express.static(__dirname, {
  maxAge: '1h',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.glb')) {
      res.setHeader('Content-Type', 'model/gltf-binary');
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    } else if (filePath.includes(path.join('vendor', ''))) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }
}));

// Admin logs route
app.get('/admin/logs', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin', 'logs.html'));
});

// Fallback to index.html for root or SPA
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`DynoX viewer server running at http://localhost:${PORT}`);
});
