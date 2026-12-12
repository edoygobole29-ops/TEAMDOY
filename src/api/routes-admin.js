import express, { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db, getMealDetails, logAdminAction } from '../db/database.js';
import {
  authMiddleware,
  PRIMARY_ADMIN_EMAIL,
  isAuthorizedOwnerEmail,
  isValidPasswordHash,
  hashPassword,
  verifyPassword,
  verifyConstantTimeSecret,
  issueSessionToken,
  verifySessionToken,
  revokeSessionToken,
} from './auth.js';
import {
  canTransitionStatus,
  validateVerificationPrerequisites,
} from '../db/state-machine.js';
import { seedDatabase } from '../db/seed.js';
import { supabaseAdmin, supabasePgPool } from '../db/supabase.js';
import {
  triggerBackgroundSupabaseSync,
  syncLocalToSupabaseWithTimeout,
  deleteMealFromSupabase,
  syncLocalToSupabase,
  ensureFreshFromSupabaseIfStale,
  saveMealPhotoToStores,
  ensurePhotoSyncedToRemote,
} from '../db/supabase-sync.js';

const router = Router();
const MEAL_UPLOADS_DIR = path.resolve(process.cwd(), '.data', 'uploads');

function detectSafeImageExtension(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  // GIF: GIF87a or GIF89a
  const gifSig = buf.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return 'gif';
  }
  return null;
}

// Brute-force protection for authentication endpoints (keyed by IP + target email)
const authAttemptsMap = new Map();
function getAuthRateKey(req, scope, email = '') {
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
    req.ip ||
    'anonymous';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return `${scope}:${clientIp}:${normalizedEmail}`;
}

function isAuthRateLimited(key, limit = 20, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  const record = authAttemptsMap.get(key);
  if (!record || now > record.resetTime) {
    return false;
  }
  return record.count >= limit;
}

function recordFailedAuthAttempt(key, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  const record = authAttemptsMap.get(key);
  if (!record || now > record.resetTime) {
    authAttemptsMap.set(key, { count: 1, resetTime: now + windowMs });
    return;
  }
  record.count += 1;
}

function clearAuthRateLimit(key) {
  authAttemptsMap.delete(key);
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
function isValidId(value) {
  return typeof value === 'string' && VALID_ID_REGEX.test(value);
}

function escapeLikePattern(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

function sanitizeImageUrl(rawUrl) {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') return null;
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) return false;
  if (trimmed.startsWith('/assets/')) {
    if (trimmed.includes('..') || trimmed.includes('\\')) return false;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return false;
  } catch (_e) {
    return false;
  }
}

function getEnvPasscode() {
  return (process.env.ADMIN_ACCESS_PASSCODE || '').trim();
}

function hasClaimedPassword() {
  const owner = db
    .prepare(`SELECT passwordHash FROM admins WHERE LOWER(email) = ?`)
    .get(PRIMARY_ADMIN_EMAIL);
  return isValidPasswordHash(owner?.passwordHash);
}

async function pullOwnerHashFromSupabaseIfNeeded() {
  if (hasClaimedPassword()) return true;
  if (!supabaseAdmin && !supabasePgPool) return false;

  try {
    let remoteHash = null;
    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin
        .from('admins')
        .select('password_hash')
        .ilike('email', PRIMARY_ADMIN_EMAIL)
        .limit(1)
        .maybeSingle();
      if (!error && isValidPasswordHash(data?.password_hash)) {
        remoteHash = data.password_hash;
      }
    } else if (supabasePgPool) {
      const result = await supabasePgPool.query(
        `SELECT password_hash FROM public.admins WHERE LOWER(email) = $1 LIMIT 1`,
        [PRIMARY_ADMIN_EMAIL]
      );
      const candidate = result.rows?.[0]?.password_hash;
      if (isValidPasswordHash(candidate)) {
        remoteHash = candidate;
      }
    }

    if (remoteHash) {
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE admins SET passwordHash = ?, updatedAt = ? WHERE LOWER(email) = ?`
      ).run(remoteHash, now, PRIMARY_ADMIN_EMAIL);
      return true;
    }
  } catch (err) {
    console.warn('Could not fetch owner password hash from Supabase:', err?.message || err);
  }
  return false;
}

/**
 * GET /api/admin/auth/status
 * Reports whether first-run owner password claim is needed (never exposes secrets or emails)
 */
router.get('/auth/status', async (_req, res) => {
  const envConfigured = getEnvPasscode().length > 0;
  if (!envConfigured) {
    await pullOwnerHashFromSupabaseIfNeeded();
  }
  const claimed = hasClaimedPassword();
  res.json({
    requiresSetup: !envConfigured && !claimed,
    envPasscodeConfigured: envConfigured,
  });
});

/**
 * GET /api/admin/auth/me
 * Verifies cryptographic Bearer token (never trusts raw email headers)
 */
router.get('/auth/me', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.json({ authenticated: false, user: null });
  }

  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session || !isAuthorizedOwnerEmail(session.email)) {
    return res.json({ authenticated: false, user: null });
  }

  const admin = db
    .prepare(
      `SELECT id, email, displayName, role, createdAt, updatedAt FROM admins WHERE LOWER(email) = ?`
    )
    .get(PRIMARY_ADMIN_EMAIL);

  if (!admin) {
    return res.json({ authenticated: false, user: null });
  }

  res.json({
    authenticated: true,
    user: admin,
  });
});

/**
 * POST /api/admin/auth/setup
 * One-time first-run owner password setup (locks automatically once claimed or when env passcode is configured)
 */
router.post('/auth/setup', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const rateKey = getAuthRateKey(req, 'setup', cleanEmail);

  if (isAuthRateLimited(rateKey)) {
    return res.status(429).json({
      error: 'Too many setup attempts. Please wait a few minutes before trying again.',
    });
  }

  try {
    if (getEnvPasscode().length > 0) {
      return res.status(403).json({
        error: 'Initial setup is disabled because an environment access passcode is configured.',
      });
    }

    if (hasClaimedPassword()) {
      return res.status(403).json({
        error: 'Administrator password has already been claimed. Please sign in normally.',
      });
    }

    if (typeof email !== 'string' || typeof password !== 'string' || !cleanEmail || !password) {
      recordFailedAuthAttempt(rateKey);
      return res.status(400).json({
        error: 'Please enter the authorized owner email and a strong password (at least 8 characters).',
      });
    }

    if (!isAuthorizedOwnerEmail(cleanEmail)) {
      recordFailedAuthAttempt(rateKey);
      return res.status(403).json({
        error: 'Access denied. Only the authorized system owner can set up and access the Admin Dashboard.',
      });
    }

    if (password.length < 8 || password.length > 128) {
      recordFailedAuthAttempt(rateKey);
      return res.status(400).json({
        error: 'Password must be between 8 and 128 characters.',
      });
    }

    const passwordHash = hashPassword(password);
    const now = new Date().toISOString();

    const setupResult = db.transaction(() => {
      const existing = db
        .prepare(`SELECT id, passwordHash FROM admins WHERE LOWER(email) = ?`)
        .get(PRIMARY_ADMIN_EMAIL);

      if (isValidPasswordHash(existing?.passwordHash)) {
        return { conflict: true };
      }

      if (existing) {
        db.prepare(
          `UPDATE admins SET passwordHash = ?, updatedAt = ? WHERE id = ?`
        ).run(passwordHash, now, existing.id);
      } else {
        db.prepare(
          `INSERT INTO admins (id, email, displayName, passwordHash, role, createdAt, updatedAt) VALUES (?, ?, ?, ?, 'admin', ?, ?)`
        ).run('admin-user-edoy', PRIMARY_ADMIN_EMAIL, 'Authorized Verifier', passwordHash, now, now);
      }

      const owner = db
        .prepare(`SELECT id, email, displayName, role FROM admins WHERE LOWER(email) = ?`)
        .get(PRIMARY_ADMIN_EMAIL);
      return { conflict: false, owner };
    })();

    if (setupResult.conflict) {
      return res.status(403).json({
        error: 'Administrator password has already been claimed. Please sign in normally.',
      });
    }

    clearAuthRateLimit(rateKey);
    const token = issueSessionToken(setupResult.owner);
    res.status(201).json({
      success: true,
      token,
      user: setupResult.owner,
    });
  } catch (err) {
    console.error('Admin setup error:', err);
    res.status(500).json({ error: 'Internal setup error. Please try again.' });
  }
});

/**
 * POST /api/admin/auth/login
 * Authenticates ONLY the authorized system owner and issues a signed HMAC Bearer token
 */
router.post('/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const rateKey = getAuthRateKey(req, 'login', cleanEmail);

  if (isAuthRateLimited(rateKey)) {
    return res.status(429).json({
      error: 'Too many sign-in attempts. Please wait a few minutes and try again.',
    });
  }

  try {
    if (typeof email !== 'string' || typeof password !== 'string' || !cleanEmail || !password) {
      recordFailedAuthAttempt(rateKey);
      return res.status(400).json({ error: 'Please enter both your email and password.' });
    }

    if (!isAuthorizedOwnerEmail(cleanEmail)) {
      recordFailedAuthAttempt(rateKey);
      return res.status(403).json({
        error: 'Access denied. Only the authorized system owner can access the Admin Dashboard.',
      });
    }

    const envPasscode = getEnvPasscode();
    let admin = db
      .prepare(`SELECT * FROM admins WHERE LOWER(email) = ?`)
      .get(PRIMARY_ADMIN_EMAIL);

    if (envPasscode.length > 0) {
      if (!verifyConstantTimeSecret(password, envPasscode)) {
        recordFailedAuthAttempt(rateKey);
        return res.status(401).json({
          error: 'Incorrect password. Please verify your credentials and try again.',
        });
      }
      if (!admin) {
        const now = new Date().toISOString();
        db.prepare(
          `INSERT INTO admins (id, email, displayName, passwordHash, role, createdAt, updatedAt) VALUES (?, ?, ?, NULL, 'admin', ?, ?)`
        ).run('admin-user-edoy', PRIMARY_ADMIN_EMAIL, 'Authorized Verifier', now, now);
        admin = db
          .prepare(`SELECT * FROM admins WHERE LOWER(email) = ?`)
          .get(PRIMARY_ADMIN_EMAIL);
      }
    } else {
      if (!isValidPasswordHash(admin?.passwordHash)) {
        await pullOwnerHashFromSupabaseIfNeeded();
        admin = db
          .prepare(`SELECT * FROM admins WHERE LOWER(email) = ?`)
          .get(PRIMARY_ADMIN_EMAIL);
      }

      if (!isValidPasswordHash(admin?.passwordHash)) {
        return res.status(403).json({
          error: 'First-run setup is required before signing in. Please set your owner password.',
          requiresSetup: true,
        });
      }
      if (!verifyPassword(password, admin.passwordHash)) {
        recordFailedAuthAttempt(rateKey);
        return res.status(401).json({
          error: 'Incorrect password. Please verify your credentials and try again.',
        });
      }
    }

    clearAuthRateLimit(rateKey);
    const user = {
      id: admin.id,
      email: admin.email,
      displayName: admin.displayName,
      role: admin.role,
    };

    const token = issueSessionToken(user);
    res.json({
      success: true,
      token,
      user,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal authentication error. Please try again.' });
  }
});

/**
 * POST /api/admin/auth/logout
 * Server-side token revocation
 */
router.post('/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    revokeSessionToken(authHeader.slice(7).trim());
  }
  res.json({ success: true });
});

/**
 * Protect all subsequent administrative routes with signed session & strict single-owner check
 */
router.use(authMiddleware);
router.use(async (req, _res, next) => {
  if (req.method === 'GET') {
    await ensureFreshFromSupabaseIfStale();
  }
  next();
});

/**
 * GET /api/admin/dashboard
 * Live database-backed overview statistics & charts
 */
router.get('/dashboard', (_req, res) => {
  try {
    const totalListings = db.prepare(`SELECT COUNT(*) as count FROM meals`).get().count;

    const verifiedMeals = db
      .prepare(`SELECT COUNT(*) as count FROM meals WHERE status = 'VERIFIED'`)
      .get().count;

    const draftListings = db
      .prepare(`SELECT COUNT(*) as count FROM meals WHERE status = 'DRAFT'`)
      .get().count;

    const flaggedListings = db
      .prepare(`SELECT COUNT(*) as count FROM meals WHERE status = 'FLAGGED'`)
      .get().count;

    const archivedListings = db
      .prepare(`SELECT COUNT(*) as count FROM meals WHERE status = 'ARCHIVED'`)
      .get().count;

    const pendingReports = db
      .prepare(
        `SELECT COUNT(*) as count FROM meal_reports WHERE status IN ('PENDING', 'UNDER_REVIEW')`
      )
      .get().count;

    const totalMealChoices = db.prepare(`SELECT COUNT(*) as count FROM meal_choices`).get().count;

    const dietaryDistribution = db
      .prepare(
        `SELECT dr.name, COUNT(mdr.mealId) as count
         FROM dietary_restrictions dr
         LEFT JOIN meal_dietary_restrictions mdr ON dr.id = mdr.dietaryId
         LEFT JOIN meals m ON mdr.mealId = m.id AND m.status = 'VERIFIED'
         GROUP BY dr.name
         ORDER BY count DESC`
      )
      .all();

    const topChosenMeals = db
      .prepare(
        `SELECT m.id, m.name, v.name as vendorName, COUNT(mc.id) as choiceCount
         FROM meals m
         JOIN vendors v ON m.vendorId = v.id
         LEFT JOIN meal_choices mc ON m.id = mc.mealId
         WHERE m.status = 'VERIFIED'
         GROUP BY m.id
         ORDER BY choiceCount DESC
         LIMIT 5`
      )
      .all();

    res.json({
      metrics: {
        totalListings,
        verifiedMeals,
        draftListings,
        flaggedListings,
        archivedListings,
        pendingReports,
        totalMealChoices,
      },
      charts: {
        dietaryDistribution,
        topChosenMeals,
      },
    });
  } catch (error) {
    console.error('Error loading admin dashboard:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard metrics.' });
  }
});

/**
 * GET /api/admin/vendors
 */
router.get('/vendors', (_req, res) => {
  try {
    const vendors = db
      .prepare(
        `SELECT v.*,
                (SELECT COUNT(*) FROM meals m WHERE m.vendorId = v.id) as mealCount
         FROM vendors v
         ORDER BY v.name ASC`
      )
      .all();
    res.json(vendors);
  } catch (error) {
    console.error('Error listing admin vendors:', error);
    res.status(500).json({ error: 'Failed to fetch campus stalls.' });
  }
});

/**
 * POST /api/admin/vendors
 */
router.post('/vendors', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { name, location, description, contactPhone } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 100) {
      return res.status(400).json({ error: 'Campus stall / vendor name is required (max 100 chars).' });
    }

    const cleanName = name.trim();
    const existing = db
      .prepare(`SELECT id, name FROM vendors WHERE LOWER(name) = LOWER(?)`)
      .get(cleanName);
    if (existing) {
      return res.status(409).json({ error: `Campus stall "${existing.name}" already exists.` });
    }

    const id = 'ven-' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    const cleanLocation =
      location && typeof location === 'string' && location.trim().length > 0
        ? location.trim().slice(0, 150)
        : 'SSU Bulan Campus';

    db.prepare(
      `INSERT INTO vendors (id, name, location, description, contactPhone, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      cleanName,
      cleanLocation,
      typeof description === 'string' ? description.trim().slice(0, 500) : '',
      typeof contactPhone === 'string' ? contactPhone.trim().slice(0, 40) : '',
      now,
      now
    );

    logAdminAction(admin.id, admin.email, 'CREATE_VENDOR', 'VENDOR', id, {
      name: cleanName,
      location: cleanLocation,
    });

    const created = db
      .prepare(`SELECT *, 0 as mealCount FROM vendors WHERE id = ?`)
      .get(id);
    await syncLocalToSupabaseWithTimeout();
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating vendor:', error);
    res.status(500).json({ error: 'Failed to create campus stall.' });
  }
});

/**
 * PATCH /api/admin/vendors/:id
 */
router.patch('/vendors/:id', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid vendor identifier format.' });
    }

    const existing = db.prepare(`SELECT * FROM vendors WHERE id = ?`).get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Campus stall not found.' });
    }

    const { name, location, description, contactPhone } = req.body || {};
    const cleanName =
      typeof name === 'string' ? name.trim().slice(0, 100) : existing.name;
    if (!cleanName) {
      return res.status(400).json({ error: 'Campus stall / vendor name cannot be empty.' });
    }

    const duplicate = db
      .prepare(`SELECT id, name FROM vendors WHERE LOWER(name) = LOWER(?) AND id != ?`)
      .get(cleanName, id);
    if (duplicate) {
      return res.status(409).json({ error: `Another campus stall named "${duplicate.name}" already exists.` });
    }

    const cleanLocation =
      typeof location === 'string'
        ? location.trim().slice(0, 150) || 'SSU Bulan Campus'
        : existing.location;
    const cleanDescription =
      typeof description === 'string' ? description.trim().slice(0, 500) : existing.description;
    const cleanPhone =
      typeof contactPhone === 'string' ? contactPhone.trim().slice(0, 40) : existing.contactPhone;
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE vendors
       SET name = ?, location = ?, description = ?, contactPhone = ?, updatedAt = ?
       WHERE id = ?`
    ).run(cleanName, cleanLocation, cleanDescription, cleanPhone, now, id);

    logAdminAction(admin.id, admin.email, 'UPDATE_VENDOR', 'VENDOR', id, {
      name: cleanName,
      location: cleanLocation,
    });

    const updated = db
      .prepare(
        `SELECT v.*, (SELECT COUNT(*) FROM meals m WHERE m.vendorId = v.id) as mealCount
         FROM vendors v WHERE v.id = ?`
      )
      .get(id);
    await syncLocalToSupabaseWithTimeout();
    res.json(updated);
  } catch (error) {
    console.error('Error updating vendor:', error);
    res.status(500).json({ error: 'Failed to update campus stall.' });
  }
});

/**
 * DELETE /api/admin/vendors/:id
 */
router.delete('/vendors/:id', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid vendor identifier format.' });
    }

    const existing = db.prepare(`SELECT * FROM vendors WHERE id = ?`).get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Campus stall not found.' });
    }

    const linkedCount = db
      .prepare(`SELECT COUNT(*) as count FROM meals WHERE vendorId = ?`)
      .get(id).count;
    if (linkedCount > 0) {
      return res.status(400).json({
        error: `Cannot delete "${existing.name}" because ${linkedCount} meal listing(s) are assigned to it. Reassign or delete those meals first.`,
      });
    }

    db.prepare(`DELETE FROM vendors WHERE id = ?`).run(id);

    logAdminAction(admin.id, admin.email, 'DELETE_VENDOR', 'VENDOR', id, {
      name: existing.name,
      location: existing.location,
    });

    await syncLocalToSupabaseWithTimeout();
    res.json({
      success: true,
      message: `Campus stall "${existing.name}" deleted.`,
      deletedId: id,
    });
  } catch (error) {
    console.error('Error deleting vendor:', error);
    res.status(500).json({ error: 'Failed to delete campus stall.' });
  }
});

/**
 * GET /api/admin/meals
 */
const ALLOWED_MEAL_STATUSES = new Set(['ALL', 'DRAFT', 'VERIFIED', 'FLAGGED', 'ARCHIVED']);
router.get('/meals', (req, res) => {
  try {
    const { status = 'ALL', search = '', vendorId = 'ALL' } = req.query;

    if (
      typeof status !== 'string' ||
      typeof search !== 'string' ||
      typeof vendorId !== 'string'
    ) {
      return res.status(400).json({ error: 'Invalid filter query parameter types.' });
    }

    const whereClauses = ['1=1'];
    const params = [];

    if (status !== 'ALL') {
      if (!ALLOWED_MEAL_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Invalid meal status filter.' });
      }
      whereClauses.push('m.status = ?');
      params.push(status);
    }

    if (vendorId !== 'ALL') {
      if (!isValidId(vendorId)) {
        return res.status(400).json({ error: 'Invalid vendor identifier filter.' });
      }
      whereClauses.push('m.vendorId = ?');
      params.push(vendorId);
    }

    const trimmedSearch = search.trim().slice(0, 120);
    if (trimmedSearch.length > 0) {
      const term = `%${escapeLikePattern(trimmedSearch.toLowerCase())}%`;
      whereClauses.push(
        `(LOWER(m.name) LIKE ? ESCAPE '\\' OR LOWER(v.name) LIKE ? ESCAPE '\\' OR LOWER(m.description) LIKE ? ESCAPE '\\')`
      );
      params.push(term, term, term);
    }

    const whereSql = whereClauses.join(' AND ');

    const mealsRaw = db
      .prepare(
        `SELECT m.*, v.name as vendorName, v.location as vendorLocation,
                a.displayName as verifiedByAdminName,
                (SELECT COUNT(*) FROM meal_choices mc WHERE mc.mealId = m.id) as choiceCount
         FROM meals m
         JOIN vendors v ON m.vendorId = v.id
         LEFT JOIN admins a ON m.verifiedByAdminId = a.id
         WHERE ${whereSql}
         ORDER BY m.updatedAt DESC`
      )
      .all(...params);

    const meals = mealsRaw.map((meal) => {
      const dietary = db
        .prepare(
          `SELECT dr.name FROM meal_dietary_restrictions mdr
           JOIN dietary_restrictions dr ON mdr.dietaryId = dr.id
           WHERE mdr.mealId = ? AND mdr.isVerified = 1`
        )
        .all(meal.id)
        .map((r) => r.name);

      const ingredients = db
        .prepare(
          `SELECT i.name FROM meal_ingredients mi
           JOIN ingredients i ON mi.ingredientId = i.id
           WHERE mi.mealId = ?`
        )
        .all(meal.id)
        .map((r) => r.name);

      const allergens = db
        .prepare(
          `SELECT a.name FROM meal_allergens ma
           JOIN allergens a ON ma.allergenId = a.id
           WHERE ma.mealId = ?`
        )
        .all(meal.id)
        .map((r) => r.name);

      return {
        ...meal,
        dietaryRestrictions: dietary,
        ingredients,
        allergens,
      };
    });

    res.json(meals);
  } catch (error) {
    console.error('Error listing admin meals:', error);
    res.status(500).json({ error: 'Failed to fetch meals table.' });
  }
});

/**
 * GET /api/admin/meals/:id
 */
router.get('/meals/:id', (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }
    const meal = getMealDetails(req.params.id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });
    res.json(meal);
  } catch (_error) {
    res.status(500).json({ error: 'Failed to load meal details.' });
  }
});

/**
 * POST /api/admin/uploads/meal-photo
 * Authenticated meal image upload with magic-byte verification & path confinement
 */
router.post(
  '/uploads/meal-photo',
  express.raw({
    type: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'application/octet-stream'],
    limit: '5mb',
  }),
  async (req, res) => {
    try {
      const admin = req.adminUser;
      const buffer = req.body;
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        return res.status(400).json({
          error: 'Please select a valid image file (JPG, PNG, WebP, or GIF).',
        });
      }

      const ext = detectSafeImageExtension(buffer);
      if (!ext) {
        return res.status(400).json({
          error: 'Unsupported image format. Please upload a valid JPG, PNG, WebP, or GIF image.',
        });
      }

      await fs.promises.mkdir(MEAL_UPLOADS_DIR, { recursive: true });
      const safeFileName = `meal-${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
      const targetPath = path.resolve(MEAL_UPLOADS_DIR, safeFileName);
      if (!targetPath.startsWith(MEAL_UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload destination.' });
      }

      await fs.promises.writeFile(targetPath, buffer, { mode: 0o644 });
      const mimeType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
      await saveMealPhotoToStores(safeFileName, mimeType, buffer);
      const imageUrl = `/assets/uploads/${safeFileName}`;

      logAdminAction(admin.id, admin.email, 'UPLOAD_MEAL_PHOTO', 'MEDIA', safeFileName, {
        sizeBytes: buffer.length,
        ext,
      });

      res.status(201).json({
        imageUrl,
        fileName: safeFileName,
        sizeBytes: buffer.length,
      });
    } catch (error) {
      console.error('Meal photo upload error:', error);
      res.status(500).json({ error: 'Failed to save uploaded meal photo.' });
    }
  }
);

/**
 * POST /api/admin/meals
 */
router.post('/meals', async (req, res) => {
  try {
    const admin = req.adminUser;
    const {
      name,
      description,
      price,
      vendorId,
      imageUrl,
      ingredients = [],
      allergens = [],
      dietary = [],
      safetyNotes,
      verificationNotes,
    } = req.body || {};

    if (!name || typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 160) {
      return res.status(400).json({ error: 'Meal name is required (max 160 characters).' });
    }

    const priceNum = parseFloat(price);
    if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 100000) {
      return res.status(400).json({ error: 'Price must be a valid non-negative number.' });
    }

    if (!isValidId(vendorId)) {
      return res.status(400).json({ error: 'Valid campus stall/vendor must be selected.' });
    }
    const vendorExists = db.prepare(`SELECT id FROM vendors WHERE id = ?`).get(vendorId);
    if (!vendorExists) {
      return res.status(400).json({ error: 'Selected campus stall/vendor does not exist.' });
    }

    const safeImageUrl = sanitizeImageUrl(imageUrl);
    if (safeImageUrl === false) {
      return res.status(400).json({
        error: 'Image URL must be an https/http link or a local /assets/ image path.',
      });
    }

    const mealId = 'meal-' + Math.random().toString(36).substring(2, 10);
    const now = new Date().toISOString();
    const status = 'DRAFT';

    db.prepare(
      `INSERT INTO meals (
        id, vendorId, name, description, price, imageUrl, status,
        verificationNotes, verifiedByAdminId, verifiedAt, safetyNotes,
        isSampleSeed, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, null, null, ?, 0, ?, ?)`
    ).run(
      mealId,
      vendorId,
      name.trim(),
      typeof description === 'string' ? description.trim().slice(0, 1500) : '',
      priceNum,
      safeImageUrl,
      status,
      typeof verificationNotes === 'string' ? verificationNotes.trim().slice(0, 1000) : null,
      typeof safetyNotes === 'string' ? safetyNotes.trim().slice(0, 1000) : null,
      now,
      now
    );

    if (Array.isArray(ingredients)) {
      for (const ing of ingredients.slice(0, 40)) {
        if (!ing || typeof ing !== 'string') continue;
        const ingName = ing.trim().slice(0, 100);
        if (!ingName) continue;
        let ingRow = db
          .prepare(`SELECT id FROM ingredients WHERE LOWER(name) = ?`)
          .get(ingName.toLowerCase());
        if (!ingRow) {
          const ingId = 'ing-' + Math.random().toString(36).substring(2, 9);
          db.prepare(`INSERT OR IGNORE INTO ingredients (id, name) VALUES (?, ?)`).run(
            ingId,
            ingName
          );
          ingRow = { id: ingId };
        }
        db.prepare(
          `INSERT OR IGNORE INTO meal_ingredients (mealId, ingredientId, isKeyIngredient) VALUES (?, ?, 1)`
        ).run(mealId, ingRow.id);
      }
    }

    if (Array.isArray(allergens)) {
      for (const alg of allergens.slice(0, 20)) {
        if (typeof alg !== 'string') continue;
        const algRow = db
          .prepare(`SELECT id FROM allergens WHERE LOWER(name) = ?`)
          .get(alg.trim().toLowerCase());
        if (algRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_allergens (mealId, allergenId, severity) VALUES (?, ?, 'CONTAINS')`
          ).run(mealId, algRow.id);
        }
      }
    }

    if (Array.isArray(dietary)) {
      for (const d of dietary.slice(0, 20)) {
        if (typeof d !== 'string') continue;
        const dRow = db
          .prepare(`SELECT id FROM dietary_restrictions WHERE LOWER(name) = ?`)
          .get(d.trim().toLowerCase());
        if (dRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_dietary_restrictions (mealId, dietaryId, verifiedByAdminId, reviewNotes, isVerified) VALUES (?, ?, ?, 'Initial creation review', 1)`
          ).run(mealId, dRow.id, admin.id);
        }
      }
    }

    logAdminAction(admin.id, admin.email, 'CREATE_MEAL', 'MEAL', mealId, {
      name: name.trim(),
      price: priceNum,
      status,
      vendorId,
    });

    const newMeal = getMealDetails(mealId);
    await ensurePhotoSyncedToRemote(safeImageUrl);
    await syncLocalToSupabaseWithTimeout();
    res.status(201).json(newMeal);
  } catch (error) {
    console.error('Error creating meal:', error);
    res.status(500).json({ error: 'Failed to create meal listing.' });
  }
});

/**
 * PATCH /api/admin/meals/:id
 */
router.patch('/meals/:id', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const existing = db.prepare(`SELECT * FROM meals WHERE id = ?`).get(id);
    if (!existing) return res.status(404).json({ error: 'Meal not found.' });

    const {
      name,
      description,
      price,
      vendorId,
      imageUrl,
      ingredients,
      allergens,
      dietary,
      safetyNotes,
      verificationNotes,
    } = req.body || {};

    let priceNum = existing.price;
    if (price !== undefined) {
      priceNum = parseFloat(price);
      if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 100000) {
        return res.status(400).json({ error: 'Price must be non-negative.' });
      }
    }

    if (vendorId !== undefined) {
      if (!isValidId(vendorId)) {
        return res.status(400).json({ error: 'Invalid vendor identifier.' });
      }
      const vendorExists = db.prepare(`SELECT id FROM vendors WHERE id = ?`).get(vendorId);
      if (!vendorExists) {
        return res.status(400).json({ error: 'Selected campus stall/vendor does not exist.' });
      }
    }

    let nextImageUrl = existing.imageUrl;
    if (imageUrl !== undefined) {
      const safeImageUrl = sanitizeImageUrl(imageUrl);
      if (safeImageUrl === false) {
        return res.status(400).json({
          error: 'Image URL must be an https/http link or a local /assets/ image path.',
        });
      }
      nextImageUrl = safeImageUrl;
    }

    const nextSafetyNotes =
      safetyNotes !== undefined
        ? typeof safetyNotes === 'string' && safetyNotes.trim()
          ? safetyNotes.trim().slice(0, 1000)
          : null
        : existing.safetyNotes;

    const nextVerificationNotes =
      verificationNotes !== undefined
        ? typeof verificationNotes === 'string' && verificationNotes.trim()
          ? verificationNotes.trim().slice(0, 1000)
          : null
        : existing.verificationNotes;

    const now = new Date().toISOString();

    db.prepare(
      `UPDATE meals SET
        name = COALESCE(?, name),
        description = COALESCE(?, description),
        price = ?,
        vendorId = COALESCE(?, vendorId),
        imageUrl = ?,
        safetyNotes = ?,
        verificationNotes = ?,
        updatedAt = ?
      WHERE id = ?`
    ).run(
      typeof name === 'string' && name.trim() ? name.trim().slice(0, 160) : null,
      typeof description === 'string' ? description.trim().slice(0, 1500) : null,
      priceNum,
      vendorId || null,
      nextImageUrl,
      nextSafetyNotes,
      nextVerificationNotes,
      now,
      id
    );

    if (Array.isArray(ingredients)) {
      db.prepare(`DELETE FROM meal_ingredients WHERE mealId = ?`).run(id);
      for (const ing of ingredients.slice(0, 40)) {
        if (!ing || typeof ing !== 'string') continue;
        const ingName = ing.trim().slice(0, 100);
        if (!ingName) continue;
        let ingRow = db
          .prepare(`SELECT id FROM ingredients WHERE LOWER(name) = ?`)
          .get(ingName.toLowerCase());
        if (!ingRow) {
          const ingId = 'ing-' + Math.random().toString(36).substring(2, 9);
          db.prepare(`INSERT OR IGNORE INTO ingredients (id, name) VALUES (?, ?)`).run(
            ingId,
            ingName
          );
          ingRow = { id: ingId };
        }
        db.prepare(
          `INSERT OR IGNORE INTO meal_ingredients (mealId, ingredientId, isKeyIngredient) VALUES (?, ?, 1)`
        ).run(id, ingRow.id);
      }
    }

    if (Array.isArray(allergens)) {
      db.prepare(`DELETE FROM meal_allergens WHERE mealId = ?`).run(id);
      for (const alg of allergens.slice(0, 20)) {
        if (typeof alg !== 'string') continue;
        const algRow = db
          .prepare(`SELECT id FROM allergens WHERE LOWER(name) = ?`)
          .get(alg.trim().toLowerCase());
        if (algRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_allergens (mealId, allergenId, severity) VALUES (?, ?, 'CONTAINS')`
          ).run(id, algRow.id);
        }
      }
    }

    if (Array.isArray(dietary)) {
      db.prepare(`DELETE FROM meal_dietary_restrictions WHERE mealId = ?`).run(id);
      for (const d of dietary.slice(0, 20)) {
        if (typeof d !== 'string') continue;
        const dRow = db
          .prepare(`SELECT id FROM dietary_restrictions WHERE LOWER(name) = ?`)
          .get(d.trim().toLowerCase());
        if (dRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_dietary_restrictions (mealId, dietaryId, verifiedByAdminId, reviewNotes, isVerified) VALUES (?, ?, ?, 'Reviewed on update', 1)`
          ).run(id, dRow.id, admin.id);
        }
      }
    }

    logAdminAction(admin.id, admin.email, 'UPDATE_MEAL', 'MEAL', id, {
      updatedFields: Object.keys(req.body || {}),
    });

    const updated = getMealDetails(id);
    await ensurePhotoSyncedToRemote(nextImageUrl);
    await syncLocalToSupabaseWithTimeout();
    res.json(updated);
  } catch (error) {
    console.error('Error updating meal:', error);
    res.status(500).json({ error: 'Failed to update meal.' });
  }
});

/**
 * POST /api/admin/meals/:id/verify
 */
router.post('/meals/:id/verify', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }
    const { notes } = req.body || {};

    const meal = getMealDetails(id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });

    const transition = canTransitionStatus(meal.status, 'VERIFIED');
    if (!transition.valid) {
      return res.status(400).json({ error: transition.error });
    }

    const prereq = validateVerificationPrerequisites({
      name: meal.name,
      price: meal.price,
      vendorId: meal.vendorId,
      ingredientsCount: (meal.ingredients || []).length,
      dietaryRestrictionsCount: (meal.dietaryRestrictions || []).length,
      verificationNotes: typeof notes === 'string' ? notes : meal.verificationNotes,
      verifierAdminId: admin.id,
    });

    if (!prereq.valid) {
      return res.status(400).json({
        error: `Verification incomplete: ${prereq.error}`,
      });
    }

    const now = new Date().toISOString();
    const verificationNotes =
      typeof notes === 'string' && notes.trim().length > 0
        ? notes.trim().slice(0, 1000)
        : meal.verificationNotes || `Verified on-site at Bulan campus by ${admin.displayName}`;

    db.prepare(
      `UPDATE meals SET
        status = 'VERIFIED',
        verifiedByAdminId = ?,
        verifiedAt = ?,
        verificationNotes = ?,
        updatedAt = ?
      WHERE id = ?`
    ).run(admin.id, now, verificationNotes, now, id);

    logAdminAction(admin.id, admin.email, 'VERIFY_MEAL', 'MEAL', id, {
      fromStatus: meal.status,
      toStatus: 'VERIFIED',
      verificationNotes,
    });

    await syncLocalToSupabaseWithTimeout();
    res.json({
      success: true,
      message: 'Meal listing successfully verified and published to the public directory.',
      meal: getMealDetails(id),
    });
  } catch (error) {
    console.error('Error verifying meal:', error);
    res.status(500).json({ error: 'Failed to verify meal.' });
  }
});

/**
 * POST /api/admin/meals/:id/flag
 */
router.post('/meals/:id/flag', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }
    const { reason } = req.body || {};

    const meal = db.prepare(`SELECT * FROM meals WHERE id = ?`).get(id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });

    const transition = canTransitionStatus(meal.status, 'FLAGGED');
    if (!transition.valid) {
      return res.status(400).json({ error: transition.error });
    }

    if (!reason || typeof reason !== 'string' || reason.trim().length === 0) {
      return res.status(400).json({ error: 'Flagging reason is required.' });
    }

    const now = new Date().toISOString();
    const cleanReason = reason.trim().slice(0, 500);
    const flagNote = `[FLAGGED by ${admin.displayName} on ${now.substring(0, 10)}]: ${cleanReason}`;

    db.prepare(
      `UPDATE meals SET
        status = 'FLAGGED',
        verificationNotes = ?,
        updatedAt = ?
      WHERE id = ?`
    ).run(flagNote, now, id);

    logAdminAction(admin.id, admin.email, 'FLAG_MEAL', 'MEAL', id, {
      fromStatus: meal.status,
      toStatus: 'FLAGGED',
      reason: cleanReason,
    });

    await syncLocalToSupabaseWithTimeout();
    res.json({
      success: true,
      message:
        'Meal flagged and immediately withdrawn from the public student directory.',
      meal: getMealDetails(id),
    });
  } catch (error) {
    console.error('Error flagging meal:', error);
    res.status(500).json({ error: 'Failed to flag meal.' });
  }
});

/**
 * POST /api/admin/meals/:id/archive
 */
router.post('/meals/:id/archive', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const meal = db.prepare(`SELECT * FROM meals WHERE id = ?`).get(id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });

    const transition = canTransitionStatus(meal.status, 'ARCHIVED');
    if (!transition.valid) {
      return res.status(400).json({ error: transition.error });
    }

    const now = new Date().toISOString();

    db.prepare(
      `UPDATE meals SET
        status = 'ARCHIVED',
        archivedAt = ?,
        updatedAt = ?
      WHERE id = ?`
    ).run(now, now, id);

    logAdminAction(admin.id, admin.email, 'ARCHIVE_MEAL', 'MEAL', id, {
      fromStatus: meal.status,
      toStatus: 'ARCHIVED',
    });

    await syncLocalToSupabaseWithTimeout();
    res.json({
      success: true,
      message: 'Meal archived.',
      meal: getMealDetails(id),
    });
  } catch (error) {
    console.error('Error archiving meal:', error);
    res.status(500).json({ error: 'Failed to archive meal.' });
  }
});

/**
 * POST /api/admin/meals/:id/reopen
 */
router.post('/meals/:id/reopen', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const meal = db.prepare(`SELECT * FROM meals WHERE id = ?`).get(id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });

    const transition = canTransitionStatus(meal.status, 'DRAFT');
    if (!transition.valid) {
      return res.status(400).json({ error: transition.error });
    }

    const now = new Date().toISOString();

    db.prepare(
      `UPDATE meals SET
        status = 'DRAFT',
        archivedAt = null,
        updatedAt = ?
      WHERE id = ?`
    ).run(now, id);

    logAdminAction(admin.id, admin.email, 'REOPEN_MEAL', 'MEAL', id, {
      fromStatus: 'ARCHIVED',
      toStatus: 'DRAFT',
    });

    await syncLocalToSupabaseWithTimeout();
    res.json({
      success: true,
      message: 'Meal reopened for review as DRAFT.',
      meal: getMealDetails(id),
    });
  } catch (error) {
    console.error('Error reopening meal:', error);
    res.status(500).json({ error: 'Failed to reopen meal.' });
  }
});

/**
 * DELETE /api/admin/meals/:id
 */
router.delete('/meals/:id', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const meal = db.prepare(`SELECT * FROM meals WHERE id = ?`).get(id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });

    db.prepare(`DELETE FROM meals WHERE id = ?`).run(id);

    logAdminAction(admin.id, admin.email, 'DELETE_MEAL', 'MEAL', id, {
      name: meal.name,
      status: meal.status,
      vendorId: meal.vendorId,
    });

    await deleteMealFromSupabase(id);
    await syncLocalToSupabaseWithTimeout();
    res.json({
      success: true,
      message: `Meal "${meal.name}" deleted.`,
      deletedId: id,
    });
  } catch (error) {
    console.error('Error deleting meal:', error);
    res.status(500).json({ error: 'Failed to delete meal listing.' });
  }
});

/**
 * GET /api/admin/reports
 */
const ALLOWED_REPORT_STATUSES = new Set(['ALL', 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']);
router.get('/reports', (req, res) => {
  try {
    const { status = 'ALL' } = req.query;
    if (typeof status !== 'string') {
      return res.status(400).json({ error: 'Invalid report status query type.' });
    }

    let whereClause = '1=1';
    const params = [];

    if (status !== 'ALL') {
      if (!ALLOWED_REPORT_STATUSES.has(status)) {
        return res.status(400).json({ error: 'Invalid report status filter.' });
      }
      whereClause = 'r.status = ?';
      params.push(status);
    }

    const reports = db
      .prepare(
        `SELECT r.*, m.name as mealName, v.name as vendorName, a.displayName as resolvedByAdminName
         FROM meal_reports r
         JOIN meals m ON r.mealId = m.id
         JOIN vendors v ON m.vendorId = v.id
         LEFT JOIN admins a ON r.resolvedByAdminId = a.id
         WHERE ${whereClause}
         ORDER BY r.submittedAt DESC`
      )
      .all(...params);

    res.json(reports);
  } catch (error) {
    console.error('Error listing reports:', error);
    res.status(500).json({ error: 'Failed to fetch reports.' });
  }
});

/**
 * PATCH /api/admin/reports/:id
 */
router.patch('/reports/:id', async (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid report identifier format.' });
    }

    const { status, adminNotes, flagMeal } = req.body || {};

    const report = db
      .prepare(`SELECT * FROM meal_reports WHERE id = ?`)
      .get(id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });

    const validStatuses = [
      'PENDING',
      'UNDER_REVIEW',
      'RESOLVED',
      'DISMISSED',
    ];

    if (status && (typeof status !== 'string' || !validStatuses.includes(status))) {
      return res.status(400).json({ error: 'Invalid report status.' });
    }

    const now = new Date().toISOString();
    const resolvedAt =
      status === 'RESOLVED' || status === 'DISMISSED' ? now : report.resolvedAt;
    const resolvedByAdminId =
      status === 'RESOLVED' || status === 'DISMISSED'
        ? admin.id
        : report.resolvedByAdminId;

    db.prepare(
      `UPDATE meal_reports SET
        status = COALESCE(?, status),
        adminNotes = COALESCE(?, adminNotes),
        resolvedByAdminId = ?,
        resolvedAt = ?
      WHERE id = ?`
    ).run(
      status || null,
      typeof adminNotes === 'string' ? adminNotes.trim().slice(0, 1000) : null,
      resolvedByAdminId,
      resolvedAt,
      id
    );

    if (flagMeal === true) {
      db.prepare(
        `UPDATE meals SET status = 'FLAGGED', updatedAt = ? WHERE id = ?`
      ).run(now, report.mealId);
      logAdminAction(admin.id, admin.email, 'FLAG_MEAL', 'MEAL', report.mealId, {
        reason: `Auto-flagged from report ${report.referenceCode}: ${report.description}`,
      });
    }

    logAdminAction(
      admin.id,
      admin.email,
      status === 'RESOLVED' ? 'RESOLVE_REPORT' : 'UPDATE_REPORT',
      'REPORT',
      id,
      {
        status,
        adminNotes,
        referenceCode: report.referenceCode,
      }
    );

    const updated = db
      .prepare(
        `SELECT r.*, m.name as mealName, v.name as vendorName, a.displayName as resolvedByAdminName
         FROM meal_reports r
         JOIN meals m ON r.mealId = m.id
         JOIN vendors v ON m.vendorId = v.id
         LEFT JOIN admins a ON r.resolvedByAdminId = a.id
         WHERE r.id = ?`
      )
      .get(id);

    await syncLocalToSupabaseWithTimeout();
    res.json(updated);
  } catch (error) {
    console.error('Error updating report:', error);
    res.status(500).json({ error: 'Failed to update report.' });
  }
});

/**
 * POST /api/admin/seed-reset
 */
router.post('/seed-reset', (_req, res) => {
  try {
    seedDatabase(true);
    syncLocalToSupabase({ pruneRemote: true }).catch(() => {});
    res.json({ success: true, message: 'Sample demonstration data reloaded.' });
  } catch (error) {
    console.error('Error resetting seed data:', error);
    res.status(500).json({ error: 'Failed to reload sample demonstration data.' });
  }
});

/**
 * GET /api/admin/audit-logs
 */
router.get('/audit-logs', (_req, res) => {
  try {
    const logs = db
      .prepare(
        `SELECT * FROM admin_audit_logs ORDER BY createdAt DESC LIMIT 100`
      )
      .all();
    res.json(logs);
  } catch (_error) {
    res.status(500).json({ error: 'Failed to fetch audit logs.' });
  }
});

/**
 * GET /api/admin/supabase-status
 */
router.get('/supabase-status', async (_req, res) => {
  try {
    const { checkSupabaseStatus } = await import('../db/supabase-sync.js');
    const status = await checkSupabaseStatus();
    res.json(status);
  } catch (_error) {
    res.status(500).json({ error: 'Failed to check Supabase status.' });
  }
});

/**
 * POST /api/admin/supabase-sync
 */
router.post('/supabase-sync', async (_req, res) => {
  try {
    const { syncLocalToSupabase } = await import('../db/supabase-sync.js');
    const result = await syncLocalToSupabase();
    res.json(result);
  } catch (_error) {
    res.status(500).json({ error: 'Failed to synchronize with Supabase.' });
  }
});

export default router;
