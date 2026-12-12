import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import publicRoutes from './src/api/routes-public.js';
import adminRoutes from './src/api/routes-admin.js';
import { ensureBaseReferenceData, seedDatabase } from './src/db/seed.js';
import { supabaseAdmin, supabasePgPool } from './src/db/supabase.js';
import {
  restoreFromSupabaseToLocal,
  triggerBackgroundSupabaseSync,
  backfillLocalUploadFilesToPhotoStores,
  getMealPhotoBuffer,
} from './src/db/supabase-sync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const PORT = Number(
    process.env.DEFAULT_APP_PORT ||
      (process.env.PORT && process.env.PORT !== process.env.NGINX_PORT ? process.env.PORT : 3000)
  );

  // Baseline HTTP security headers (iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Initialize base schema/reference data, restore authoritative Supabase state FIRST,
  // and only seed sample meals if neither Supabase nor local SQLite has meals yet.
  try {
    ensureBaseReferenceData();

    if (supabaseAdmin || supabasePgPool) {
      const restored = await restoreFromSupabaseToLocal({
        preferRemote: true,
      });

      if (restored?.success && restored.remoteMealCount > 0) {
        console.log(
          `Restored from Supabase (${restored.remoteMealCount} remote meal(s), ${restored.restoredMeals} newly added locally).`
        );
      } else if (restored?.success && restored.remoteMealCount === 0) {
        seedDatabase(false);
        console.log('Database initialized and baseline seed data created.');
        triggerBackgroundSupabaseSync();
      } else {
        seedDatabase(false);
        console.warn('Supabase unavailable at startup; initialized local database without overwriting remote.');
      }
    } else {
      seedDatabase(false);
      console.log('Database initialized and seed data verified.');
    }
    backfillLocalUploadFilesToPhotoStores().catch(() => {});
  } catch (err) {
    console.error('Database startup error:', err);
  }

  // Serve uploaded meal photos from .data/uploads (with Supabase/SQLite persistent fallback)
  const uploadsDir = path.resolve(process.cwd(), '.data', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use(
    '/assets/uploads',
    express.static(uploadsDir, {
      index: false,
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=604800');
      },
    })
  );
  app.get('/assets/uploads/:filename', async (req, res) => {
    try {
      const photo = await getMealPhotoBuffer(req.params.filename);
      if (!photo) {
        return res.status(404).end();
      }
      res.setHeader('Content-Type', photo.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800');
      return res.send(photo.buffer);
    } catch (_err) {
      return res.status(404).end();
    }
  });
  app.use('/assets/uploads', (_req, res) => {
    res.status(404).end();
  });

  app.use(express.json({ limit: '256kb' }));

  // Mount API Endpoints (never cache dynamic meal/admin JSON across refreshes)
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });
  app.use('/api', publicRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite middleware in development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production static serving
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  // Safe global error handler (no stack trace leakage)
  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request payload.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Uploaded file exceeds the 5 MB size limit.' });
    }
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected internal error occurred. Please try again later.' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Campus Meal Guide server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
