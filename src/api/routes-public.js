import { Router } from 'express';
import { db, getMealDetails } from '../db/database.js';
import { triggerBackgroundSupabaseSync } from '../db/supabase-sync.js';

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

/**
 * GET /api/meals
 * Public directory listing - ENFORCES VERIFIED STATUS ONLY
 */
router.get('/meals', (req, res) => {
  try {
    const {
      search = '',
      dietary = '',
      maxPrice,
      sort = 'newest',
      page = '1',
      limit = '9',
    } = req.query;

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit) || 9));
    const offset = (pageNum - 1) * limitNum;

    // Base query: Strictly VERIFIED only
    let whereClauses = ["m.status = 'VERIFIED'"];
    const params = [];

    // Search filter
    if (search && typeof search === 'string' && search.trim().length > 0) {
      const term = `%${search.trim().toLowerCase()}%`;
      whereClauses.push(
        `(LOWER(m.name) LIKE ? OR LOWER(m.description) LIKE ? OR LOWER(v.name) LIKE ? OR LOWER(v.location) LIKE ?)`
      );
      params.push(term, term, term, term);
    }

    // Max price filter
    if (maxPrice !== undefined && maxPrice !== '') {
      const priceVal = parseFloat(maxPrice);
      if (!isNaN(priceVal) && priceVal >= 0) {
        whereClauses.push('m.price <= ?');
        params.push(priceVal);
      }
    }

    // Dietary filter
    let dietaryList = [];
    if (dietary && typeof dietary === 'string') {
      dietaryList = dietary
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
    }

    if (dietaryList.length > 0) {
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
    }

    const whereSql = whereClauses.join(' AND ');

    // Sorting
    let orderBySql = 'm.createdAt DESC';
    if (sort === 'price_asc') orderBySql = 'm.price ASC';
    else if (sort === 'price_desc') orderBySql = 'm.price DESC';
    else if (sort === 'name_asc') orderBySql = 'm.name ASC';
    else if (sort === 'most_chosen') orderBySql = 'choiceCount DESC, m.createdAt DESC';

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
router.get('/meals/:id', (req, res) => {
  try {
    const { id } = req.params;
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

/**
 * POST /api/meals/:id/choices
 * Anonymous "I Chose This" event recording
 */
router.post('/meals/:id/choices', (req, res) => {
  const ip = req.ip || 'anonymous';
  if (!checkRateLimit(ip, 30, 60000)) {
    return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
  }

  try {
    const { id } = req.params;
    const { dedupToken } = req.body || {};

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
    if (dedupToken && typeof dedupToken === 'string') {
      const recent = db
        .prepare(
          `SELECT id FROM meal_choices 
           WHERE mealId = ? AND dedupToken = ? AND datetime(createdAt) > datetime('now', '-2 hours')`
        )
        .get(id, dedupToken);

      if (recent) {
        const countRow = db
          .prepare(`SELECT COUNT(*) as count FROM meal_choices WHERE mealId = ?`)
          .get(id);
        return res.json({
          success: true,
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
    ).run(choiceId, id, dedupToken || null, now);

    const countRow = db
      .prepare(`SELECT COUNT(*) as count FROM meal_choices WHERE mealId = ?`)
      .get(id);

    triggerBackgroundSupabaseSync();
    res.status(201).json({
      success: true,
      message: 'Meal choice recorded. Thank you for using Campus Meal Guide!',
      choiceCount: countRow.count,
    });
  } catch (error) {
    console.error('Error recording meal choice:', error);
    res.status(500).json({ error: 'Failed to record meal choice event.' });
  }
});

/**
 * POST /api/meals/:id/reports
 * Student report for incorrect/unsafe meal info
 */
router.post('/meals/:id/reports', (req, res) => {
  const ip = req.ip || 'anonymous';
  if (!checkRateLimit(ip, 10, 60000)) {
    return res.status(429).json({ error: 'Submission limit reached. Please wait a minute.' });
  }

  try {
    const { id } = req.params;
    const { category, description, optionalContact } = req.body;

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

    if (!category || !validCategories.includes(category)) {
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

    if (optionalContact && typeof optionalContact === 'string' && optionalContact.length > 100) {
      return res.status(400).json({
        error: 'Contact details exceed maximum allowed length (100 characters).',
      });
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

    triggerBackgroundSupabaseSync();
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
  } catch (error) {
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
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch allergens.' });
  }
});

/**
 * GET /api/vendors
 */
router.get('/vendors', (_req, res) => {
  try {
    const list = db
      .prepare(`SELECT * FROM vendors ORDER BY name ASC`)
      .all();
    res.json(list);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch campus food vendors.' });
  }
});

/**
 * GET /api/system/deployment-info
 * Returns system architecture status as defined in deployment-diagram-supabase
 */
router.get('/system/deployment-info', (_req, res) => {
  res.json({
    architecture: 'Render + Supabase PostgreSQL + Google Identity',
    databaseHost: 'Supabase (PostgreSQL server)',
    applicationHost: 'Render (Next.js + REST API)',
    identityProvider: 'Google Identity (OpenID Connect)',
    connectionType: 'SQL over TCP (pooled connection)',
    diagramUrl: '/assets/aistudio/deployment-diagram-supabase_0225f294.svg',
    isSupabaseConfigured: !!(process.env.SUPABASE_URL || process.env.SUPABASE_DB_URL || process.env.DATABASE_URL),
    mode: process.env.SUPABASE_DB_URL || process.env.DATABASE_URL
      ? 'supabase_pool'
      : process.env.SUPABASE_URL
      ? 'supabase_api'
      : 'local_sqlite_fallback',
  });
});

export default router;
