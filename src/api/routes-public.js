import { Router } from 'express';
import { db, getMealDetails } from '../db/database.js';
import {
  ensureFreshFromSupabaseIfStale,
  deleteMealChoiceFromSupabase,
  syncLocalToSupabaseWithTimeout,
} from '../db/supabase-sync.js';

const router = Router();

// In-memory rate limiting map for public submissions
const ipRateLimitMap = new Map();

function checkRateLimit(ip, limit = 15, windowMs = 60000) {
  const now = Date.now();
  const record = ipRateLimitMap.get(ip);
  if (!record || now > record.resetTime) {
    ipRateLimitMap.set(ip, { count: 1, resetTime: now + windowMs });
    return true;
  }
  if (record.count >= limit) {
    return false;
  }
  record.count++;
  return true;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
function isValidId(value) {
  return typeof value === 'string' && VALID_ID_REGEX.test(value);
}

function escapeLikePattern(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
}

const SORT_SQL_MAP = Object.freeze({
  newest: 'm.createdAt DESC',
  price_asc: 'm.price ASC',
  price_desc: 'm.price DESC',
  name_asc: 'm.name ASC',
  most_chosen: 'choiceCount DESC, m.createdAt DESC',
});

/**
 * GET /api/meals
 * Public directory listing - ENFORCES VERIFIED STATUS ONLY & PARAMETERIZED QUERIES
 */
router.get('/meals', async (req, res) => {
  try {
    await ensureFreshFromSupabaseIfStale();
    const {
      search = '',
      dietary = '',
      maxPrice,
      sort = 'newest',
      page = '1',
      limit = '9',
    } = req.query;

    // Reject HTTP parameter pollution (arrays/objects)
    if (
      typeof search !== 'string' ||
      typeof dietary !== 'string' ||
      typeof sort !== 'string' ||
      typeof page !== 'string' ||
      typeof limit !== 'string'
    ) {
      return res.status(400).json({ error: 'Invalid query parameter types.' });
    }

    const pageNum = Math.max(1, Math.min(1000, parseInt(page, 10) || 1));
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 9));
    const offset = (pageNum - 1) * limitNum;

    // Base query: Strictly VERIFIED only
    const whereClauses = ["m.status = 'VERIFIED'"];
    const params = [];

    // Search filter (length-capped, wildcard-escaped, strictly parameterized)
    const trimmedSearch = search.trim().slice(0, 120);
    if (trimmedSearch.length > 0) {
      const term = `%${escapeLikePattern(trimmedSearch.toLowerCase())}%`;
      whereClauses.push(
        `(LOWER(m.name) LIKE ? ESCAPE '\\' OR LOWER(m.description) LIKE ? ESCAPE '\\' OR LOWER(v.name) LIKE ? ESCAPE '\\' OR LOWER(v.location) LIKE ? ESCAPE '\\')`
      );
      params.push(term, term, term, term);
    }

    // Max price filter
    if (maxPrice !== undefined && maxPrice !== '') {
      if (typeof maxPrice !== 'string') {
        return res.status(400).json({ error: 'Invalid maxPrice parameter.' });
      }
      const priceVal = parseFloat(maxPrice);
      if (Number.isFinite(priceVal) && priceVal >= 0 && priceVal <= 100000) {
        whereClauses.push('m.price <= ?');
        params.push(priceVal);
      }
    }

    // Dietary filter (capped & parameterized)
    const dietaryList = dietary
      .split(',')
      .map((d) => d.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 10);

    for (const dietName of dietaryList) {
      whereClauses.push(`
        EXISTS (
          SELECT 1 FROM meal_dietary_restrictions mdr
          JOIN dietary_restrictions dr ON mdr.dietaryId = dr.id
          WHERE mdr.mealId = m.id AND mdr.isVerified = 1 AND LOWER(dr.name) = ?
        )
      `);
      params.push(dietName.toLowerCase());
    }

    const whereSql = whereClauses.join(' AND ');

    // Strict allowlist mapping for ORDER BY
    const orderBySql = Object.prototype.hasOwnProperty.call(SORT_SQL_MAP, sort)
      ? SORT_SQL_MAP[sort]
      : SORT_SQL_MAP.newest;

    // Count query
    const countSql = `
      SELECT COUNT(DISTINCT m.id) as total
      FROM meals m
      JOIN vendors v ON m.vendorId = v.id
      WHERE ${whereSql}
    `;
    const countRow = db.prepare(countSql).get(...params);
    const total = countRow ? countRow.total : 0;
    const totalPages = Math.ceil(total / limitNum);

    // Items query
    const itemsSql = `
      SELECT 
        m.id, m.name, m.description, m.price, m.imageUrl, m.status,
        m.verificationNotes, m.verifiedAt, m.safetyNotes, m.isSampleSeed,
        m.createdAt, m.updatedAt,
        v.id as vendorId, v.name as vendorName, v.location as vendorLocation,
        (SELECT COUNT(*) FROM meal_choices mc WHERE mc.mealId = m.id) as choiceCount
      FROM meals m
      JOIN vendors v ON m.vendorId = v.id
      WHERE ${whereSql}
      ORDER BY ${orderBySql}
      LIMIT ? OFFSET ?
    `;

    const rawMeals = db.prepare(itemsSql).all(...params, limitNum, offset);

    // Hydrate each meal with ingredients, allergens, and dietary restrictions
    const meals = rawMeals.map((meal) => {
      const ingredients = db
        .prepare(
          `SELECT i.name FROM meal_ingredients mi
           JOIN ingredients i ON mi.ingredientId = i.id
           WHERE mi.mealId = ? ORDER BY mi.isKeyIngredient DESC, i.name ASC`
        )
        .all(meal.id)
        .map((r) => r.name);

      const allergens = db
        .prepare(
          `SELECT a.name FROM meal_allergens ma
           JOIN allergens a ON ma.allergenId = a.id
           WHERE ma.mealId = ? ORDER BY a.name ASC`
        )
        .all(meal.id)
        .map((r) => r.name);

      const dietaryRestrictions = db
        .prepare(
          `SELECT dr.name FROM meal_dietary_restrictions mdr
           JOIN dietary_restrictions dr ON mdr.dietaryId = dr.id
           WHERE mdr.mealId = ? AND mdr.isVerified = 1 ORDER BY dr.name ASC`
        )
        .all(meal.id)
        .map((r) => r.name);

      return {
        ...meal,
        ingredients,
        allergens,
        dietaryRestrictions,
      };
    });

    res.json({
      items: meals,
      total,
      page: pageNum,
      totalPages,
      limit: limitNum,
    });
  } catch (error) {
    console.error('Error fetching public meals:', error);
    res.status(500).json({ error: 'Failed to retrieve meal directory listings.' });
  }
});

/**
 * GET /api/meals/:id
 * Public meal details - STRICTLY ENFORCES VERIFIED STATUS
 */
router.get('/meals/:id', async (req, res) => {
  try {
    await ensureFreshFromSupabaseIfStale();
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const meal = getMealDetails(id);
    if (!meal || meal.status !== 'VERIFIED') {
      return res.status(404).json({
        error:
          'Meal not found or not currently verified for public display in the student directory.',
      });
    }

    res.json(meal);
  } catch (error) {
    console.error('Error fetching meal detail:', error);
    res.status(500).json({ error: 'Failed to retrieve meal details.' });
  }
});

function extractStudentToken(req) {
  const candidates = [
    req.body?.dedupToken,
    req.query?.token,
    req.headers['x-student-token'],
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim().slice(0, 100);
    }
  }
  return null;
}

/**
 * GET /api/choices
 * Returns meal IDs currently chosen by a student browser token
 */
router.get('/choices', async (req, res) => {
  try {
    await ensureFreshFromSupabaseIfStale();
    const token = extractStudentToken(req);
    if (!token) {
      return res.json({ chosenMealIds: [] });
    }

    const rows = db
      .prepare(
        `SELECT DISTINCT mc.mealId
         FROM meal_choices mc
         JOIN meals m ON mc.mealId = m.id
         WHERE mc.dedupToken = ? AND m.status = 'VERIFIED'`
      )
      .all(token);

    res.json({
      chosenMealIds: rows.map((r) => r.mealId),
    });
  } catch (error) {
    console.error('Error fetching student choices:', error);
    res.status(500).json({ error: 'Failed to retrieve chosen meals.' });
  }
});

/**
 * POST /api/meals/:id/choices
 * Anonymous "I Chose This" event recording
 */
router.post('/meals/:id/choices', async (req, res) => {
  const ip = req.ip || 'anonymous';
  if (!checkRateLimit(ip, 30, 60000)) {
    return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
  }

  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const safeDedupToken = extractStudentToken(req);

    // Validate meal exists and is VERIFIED
    const meal = db
      .prepare(`SELECT status FROM meals WHERE id = ?`)
      .get(id);

    if (!meal || meal.status !== 'VERIFIED') {
      return res.status(400).json({
        error: 'Only currently verified meals can receive meal choice actions.',
      });
    }

    // Deduplication check
    if (safeDedupToken) {
      const existing = db
        .prepare(`SELECT id FROM meal_choices WHERE mealId = ? AND dedupToken = ? LIMIT 1`)
        .get(id, safeDedupToken);

      if (existing) {
        const countRow = db
          .prepare(`SELECT COUNT(*) as count FROM meal_choices WHERE mealId = ?`)
          .get(id);
        return res.json({
          success: true,
          chosen: true,
          message: 'Meal choice already recorded for this session.',
          choiceCount: countRow.count,
          alreadyRecorded: true,
        });
      }
    }

    const choiceId = 'choice-' + Math.random().toString(36).substring(2, 10);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO meal_choices (id, mealId, dedupToken, createdAt) VALUES (?, ?, ?, ?)`
    ).run(choiceId, id, safeDedupToken, now);

    const countRow = db
      .prepare(`SELECT COUNT(*) as count FROM meal_choices WHERE mealId = ?`)
      .get(id);

    await syncLocalToSupabaseWithTimeout();
    res.status(201).json({
      success: true,
      chosen: true,
      message: 'Meal choice recorded. Thank you for using Campus Meal Guide!',
      choiceCount: countRow.count,
    });
  } catch (error) {
    console.error('Error recording meal choice:', error);
    res.status(500).json({ error: 'Failed to record meal choice event.' });
  }
});

/**
 * DELETE /api/meals/:id/choices
 * Anonymous unchoose action for a previously chosen meal
 */
router.delete('/meals/:id/choices', async (req, res) => {
  const ip = req.ip || 'anonymous';
  if (!checkRateLimit(ip, 30, 60000)) {
    return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
  }

  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const safeDedupToken = extractStudentToken(req);
    if (!safeDedupToken) {
      return res.status(400).json({ error: 'Student session token is required to unchoose a meal.' });
    }

    const meal = db
      .prepare(`SELECT status FROM meals WHERE id = ?`)
      .get(id);

    if (!meal || meal.status !== 'VERIFIED') {
      return res.status(400).json({
        error: 'Only currently verified meals can be updated.',
      });
    }

    const result = db
      .prepare(`DELETE FROM meal_choices WHERE mealId = ? AND dedupToken = ?`)
      .run(id, safeDedupToken);

    const countRow = db
      .prepare(`SELECT COUNT(*) as count FROM meal_choices WHERE mealId = ?`)
      .get(id);

    if (result.changes > 0) {
      await deleteMealChoiceFromSupabase(id, safeDedupToken);
      await syncLocalToSupabaseWithTimeout();
    }

    res.json({
      success: true,
      chosen: false,
      message: 'Meal choice removed.',
      choiceCount: countRow.count,
    });
  } catch (error) {
    console.error('Error removing meal choice:', error);
    res.status(500).json({ error: 'Failed to remove meal choice.' });
  }
});

/**
 * POST /api/meals/:id/reports
 * Student report for incorrect/unsafe meal info
 */
router.post('/meals/:id/reports', async (req, res) => {
  const ip = req.ip || 'anonymous';
  if (!checkRateLimit(ip, 10, 60000)) {
    return res.status(429).json({ error: 'Submission limit reached. Please wait a minute.' });
  }

  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ error: 'Invalid meal identifier format.' });
    }

    const { category, description, optionalContact } = req.body || {};

    const meal = db
      .prepare(`SELECT id, name, status FROM meals WHERE id = ?`)
      .get(id);

    if (!meal) {
      return res.status(404).json({ error: 'Meal listing not found.' });
    }

    const validCategories = [
      'Incorrect ingredients',
      'Missing allergen information',
      'Incorrect dietary classification',
      'Incorrect price',
      'Outdated meal information',
      'Other',
    ];

    if (!category || typeof category !== 'string' || !validCategories.includes(category)) {
      return res.status(400).json({
        error: `Invalid report category. Must be one of: ${validCategories.join(', ')}`,
      });
    }

    if (!description || typeof description !== 'string' || description.trim().length < 8) {
      return res.status(400).json({
        error: 'Please provide a clear description of the issue (at least 8 characters).',
      });
    }

    if (description.length > 1000) {
      return res.status(400).json({
        error: 'Description exceeds maximum allowed length (1000 characters).',
      });
    }

    if (optionalContact !== undefined && optionalContact !== null) {
      if (typeof optionalContact !== 'string' || optionalContact.length > 100) {
        return res.status(400).json({
          error: 'Contact details exceed maximum allowed length (100 characters).',
        });
      }
    }

    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const referenceCode = `RPT-2026-${randomSuffix}`;
    const reportId = 'rpt-' + Math.random().toString(36).substring(2, 10);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO meal_reports (
        id, referenceCode, mealId, category, description, optionalContact,
        status, adminNotes, resolvedByAdminId, resolvedAt, submittedAt
      ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', null, null, null, ?)`
    ).run(
      reportId,
      referenceCode,
      id,
      category,
      description.trim(),
      optionalContact ? optionalContact.trim() : null,
      now
    );

    await syncLocalToSupabaseWithTimeout();
    res.status(201).json({
      success: true,
      referenceCode,
      message:
        'Report successfully submitted to the SorsU Bulan Campus Verifier team. Thank you for keeping student meals safe!',
    });
  } catch (error) {
    console.error('Error submitting report:', error);
    res.status(500).json({ error: 'Failed to submit report. Please try again later.' });
  }
});

/**
 * GET /api/dietary-restrictions
 */
router.get('/dietary-restrictions', (_req, res) => {
  try {
    const list = db
      .prepare(`SELECT * FROM dietary_restrictions ORDER BY name ASC`)
      .all();
    res.json(list);
  } catch (_error) {
    res.status(500).json({ error: 'Failed to fetch dietary restrictions.' });
  }
});

/**
 * GET /api/allergens
 */
router.get('/allergens', (_req, res) => {
  try {
    const list = db
      .prepare(`SELECT * FROM allergens ORDER BY name ASC`)
      .all();
    res.json(list);
  } catch (_error) {
    res.status(500).json({ error: 'Failed to fetch allergens.' });
  }
});

/**
 * GET /api/vendors
 */
router.get('/vendors', async (_req, res) => {
  try {
    await ensureFreshFromSupabaseIfStale();
    const list = db
      .prepare(`SELECT * FROM vendors ORDER BY name ASC`)
      .all();
    res.json(list);
  } catch (_error) {
    res.status(500).json({ error: 'Failed to fetch campus food vendors.' });
  }
});

/**
 * GET /api/system/deployment-info
 */
router.get('/system/deployment-info', (_req, res) => {
  res.json({
    architecture: 'Render + Supabase PostgreSQL + Google Identity',
    databaseHost: 'Supabase (PostgreSQL server)',
    applicationHost: 'Render (Next.js + REST API)',
    identityProvider: 'Google Identity (OpenID Connect)',
    connectionType: 'SQL over TCP (pooled connection)',
    diagramUrl: '/assets/aistudio/deployment-diagram-supabase_0225f294.svg',
    isSupabaseConfigured: !!(
      process.env.SUPABASE_URL ||
      process.env.SUPABASE_DB_URL ||
      process.env.DATABASE_URL
    ),
    mode:
      process.env.SUPABASE_DB_URL || process.env.DATABASE_URL
        ? 'supabase_pool'
        : process.env.SUPABASE_URL
        ? 'supabase_api'
        : 'local_sqlite_fallback',
  });
});

export default router;
