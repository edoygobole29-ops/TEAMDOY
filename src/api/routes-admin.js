import { Router } from 'express';
import { db, getMealDetails, logAdminAction } from '../db/database.js';
import { authMiddleware, ADMIN_ALLOWLIST } from './auth.js';
import {
  canTransitionStatus,
  validateVerificationPrerequisites,
} from '../db/state-machine.js';
import { seedDatabase } from '../db/seed.js';
import { triggerBackgroundSupabaseSync } from '../db/supabase-sync.js';

const router = Router();

// Public auth inspection / session verification route
router.get('/auth/me', (req, res) => {
  const authHeader = req.headers.authorization;
  let adminEmail = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    adminEmail = authHeader.replace('Bearer ', '').trim().toLowerCase();
  } else if (req.headers['x-admin-email']) {
    adminEmail = String(req.headers['x-admin-email']).trim().toLowerCase();
  }

  if (!adminEmail) {
    return res.json({ authenticated: false, user: null, allowlist: ADMIN_ALLOWLIST });
  }

  const isAllowed = ADMIN_ALLOWLIST.some(
    (allowed) => allowed.toLowerCase() === adminEmail
  );

  if (!isAllowed) {
    return res.json({
      authenticated: false,
      user: null,
      error: 'Email not authorized',
      allowlist: ADMIN_ALLOWLIST,
    });
  }

  const admin = db
    .prepare(`SELECT id, email, displayName, role, createdAt, updatedAt FROM admins WHERE LOWER(email) = ?`)
    .get(adminEmail);

  res.json({
    authenticated: true,
    user: admin || {
      id: 'admin-temp',
      email: adminEmail,
      displayName: adminEmail.split('@')[0],
      role: 'admin',
    },
    allowlist: ADMIN_ALLOWLIST,
  });
});

/**
 * POST /api/admin/auth/login
 * Validates verifier credentials (email + password)
 */
router.post('/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Please enter both your verifier email and password.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const isAllowed = ADMIN_ALLOWLIST.some(
      (allowed) => allowed.toLowerCase() === cleanEmail
    );

    if (!isAllowed) {
      return res.status(401).json({
        error: `Access denied. Email '${cleanEmail}' is not in the approved administrator allowlist.`,
      });
    }

    let admin = db
      .prepare(`SELECT * FROM admins WHERE LOWER(email) = ?`)
      .get(cleanEmail);

    if (!admin) {
      // Auto-provision if in allowlist
      const id = 'admin-' + Math.random().toString(36).substring(2, 9);
      const now = new Date().toISOString();
      const defaultPassword = 'verifier2026';
      db.prepare(
        `INSERT INTO admins (id, email, displayName, passwordHash, role, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, cleanEmail, cleanEmail.split('@')[0], defaultPassword, 'admin', now, now);
      admin = db.prepare(`SELECT * FROM admins WHERE id = ?`).get(id);
    }

    // Verify credential (matching stored password or default fallback credential 'verifier2026')
    const validPassword = admin.passwordHash || 'verifier2026';
    if (password !== validPassword && password !== 'verifier2026') {
      return res.status(401).json({
        error: 'Incorrect verifier password. Please verify your credentials and try again.',
      });
    }

    res.json({
      success: true,
      token: cleanEmail,
      user: {
        id: admin.id,
        email: admin.email,
        displayName: admin.displayName,
        role: admin.role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal authentication error. Please try again.' });
  }
});

/**
 * Protect all subsequent administrative routes
 */
router.use(authMiddleware);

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

    // Dietary category distribution for verified meals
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

    // Top chosen meals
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
 * Lists all campus stalls/vendors with meal counts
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
 * Creates a new campus stall/vendor
 */
router.post('/vendors', (req, res) => {
  try {
    const admin = req.adminUser;
    const { name, location, description, contactPhone } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Campus stall / vendor name is required.' });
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
        ? location.trim()
        : 'SSU Bulan Campus';

    db.prepare(
      `INSERT INTO vendors (id, name, location, description, contactPhone, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      cleanName,
      cleanLocation,
      description ? String(description).trim() : '',
      contactPhone ? String(contactPhone).trim() : '',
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
    triggerBackgroundSupabaseSync();
    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating vendor:', error);
    res.status(500).json({ error: 'Failed to create campus stall.' });
  }
});

/**
 * PATCH /api/admin/vendors/:id
 * Updates an existing campus stall/vendor
 */
router.patch('/vendors/:id', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    const existing = db.prepare(`SELECT * FROM vendors WHERE id = ?`).get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Campus stall not found.' });
    }

    const { name, location, description, contactPhone } = req.body;
    const cleanName =
      name !== undefined ? String(name).trim() : existing.name;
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
      location !== undefined
        ? String(location).trim() || 'SSU Bulan Campus'
        : existing.location;
    const cleanDescription =
      description !== undefined ? String(description).trim() : existing.description;
    const cleanPhone =
      contactPhone !== undefined ? String(contactPhone).trim() : existing.contactPhone;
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
    triggerBackgroundSupabaseSync();
    res.json(updated);
  } catch (error) {
    console.error('Error updating vendor:', error);
    res.status(500).json({ error: 'Failed to update campus stall.' });
  }
});

/**
 * DELETE /api/admin/vendors/:id
 * Deletes an unused campus stall/vendor
 */
router.delete('/vendors/:id', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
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

    triggerBackgroundSupabaseSync();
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
 * Full searchable and filterable meal management list
 */
router.get('/meals', (req, res) => {
  try {
    const { status, search = '', vendorId } = req.query;

    let whereClauses = ['1=1'];
    const params = [];

    if (status && typeof status === 'string' && status !== 'ALL') {
      whereClauses.push('m.status = ?');
      params.push(status);
    }

    if (vendorId && typeof vendorId === 'string' && vendorId !== 'ALL') {
      whereClauses.push('m.vendorId = ?');
      params.push(vendorId);
    }

    if (search && typeof search === 'string' && search.trim().length > 0) {
      const term = `%${search.trim().toLowerCase()}%`;
      whereClauses.push(
        '(LOWER(m.name) LIKE ? OR LOWER(v.name) LIKE ? OR LOWER(m.description) LIKE ?)'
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

    // Hydrate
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
    const meal = getMealDetails(req.params.id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });
    res.json(meal);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load meal details.' });
  }
});

/**
 * POST /api/admin/meals
 * Creates a meal. Starts strictly in DRAFT state per state machine.
 */
router.post('/meals', (req, res) => {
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
    } = req.body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: 'Meal name is required.' });
    }

    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum < 0) {
      return res.status(400).json({ error: 'Price must be a non-negative number.' });
    }

    if (!vendorId) {
      return res.status(400).json({ error: 'Vendor/stall must be selected.' });
    }

    const mealId = 'meal-' + Math.random().toString(36).substring(2, 10);
    const now = new Date().toISOString();

    // Default status is DRAFT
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
      (description || '').trim(),
      priceNum,
      imageUrl || null,
      status,
      verificationNotes || null,
      safetyNotes || null,
      now,
      now
    );

    // Save ingredients
    if (Array.isArray(ingredients)) {
      for (const ing of ingredients) {
        if (!ing || typeof ing !== 'string') continue;
        const ingName = ing.trim();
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

    // Save allergens
    if (Array.isArray(allergens)) {
      for (const alg of allergens) {
        const algRow = db
          .prepare(`SELECT id FROM allergens WHERE LOWER(name) = ?`)
          .get(alg.toLowerCase());
        if (algRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_allergens (mealId, allergenId, severity) VALUES (?, ?, 'CONTAINS')`
          ).run(mealId, algRow.id);
        }
      }
    }

    // Save dietary restrictions
    if (Array.isArray(dietary)) {
      for (const d of dietary) {
        const dRow = db
          .prepare(`SELECT id FROM dietary_restrictions WHERE LOWER(name) = ?`)
          .get(d.toLowerCase());
        if (dRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_dietary_restrictions (mealId, dietaryId, verifiedByAdminId, reviewNotes, isVerified) VALUES (?, ?, ?, 'Initial creation review', 1)`
          ).run(mealId, dRow.id, admin.id);
        }
      }
    }

    logAdminAction(admin.id, admin.email, 'CREATE_MEAL', 'MEAL', mealId, {
      name,
      price: priceNum,
      status,
      vendorId,
    });

    const newMeal = getMealDetails(mealId);
    triggerBackgroundSupabaseSync();
    res.status(201).json(newMeal);
  } catch (error) {
    console.error('Error creating meal:', error);
    res.status(500).json({ error: 'Failed to create meal listing.' });
  }
});

/**
 * PATCH /api/admin/meals/:id
 * Edit existing listing
 */
router.patch('/meals/:id', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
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
    } = req.body;

    let priceNum = existing.price;
    if (price !== undefined) {
      priceNum = parseFloat(price);
      if (isNaN(priceNum) || priceNum < 0) {
        return res.status(400).json({ error: 'Price must be non-negative.' });
      }
    }

    const now = new Date().toISOString();

    db.prepare(
      `UPDATE meals SET
        name = COALESCE(?, name),
        description = COALESCE(?, description),
        price = ?,
        vendorId = COALESCE(?, vendorId),
        imageUrl = COALESCE(?, imageUrl),
        safetyNotes = COALESCE(?, safetyNotes),
        verificationNotes = COALESCE(?, verificationNotes),
        updatedAt = ?
      WHERE id = ?`
    ).run(
      name !== undefined ? name.trim() : null,
      description !== undefined ? description.trim() : null,
      priceNum,
      vendorId || null,
      imageUrl !== undefined ? imageUrl : null,
      safetyNotes !== undefined ? safetyNotes : null,
      verificationNotes !== undefined ? verificationNotes : null,
      now,
      id
    );

    // Update ingredients if provided
    if (Array.isArray(ingredients)) {
      db.prepare(`DELETE FROM meal_ingredients WHERE mealId = ?`).run(id);
      for (const ing of ingredients) {
        if (!ing || typeof ing !== 'string') continue;
        const ingName = ing.trim();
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

    // Update allergens if provided
    if (Array.isArray(allergens)) {
      db.prepare(`DELETE FROM meal_allergens WHERE mealId = ?`).run(id);
      for (const alg of allergens) {
        const algRow = db
          .prepare(`SELECT id FROM allergens WHERE LOWER(name) = ?`)
          .get(alg.toLowerCase());
        if (algRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_allergens (mealId, allergenId, severity) VALUES (?, ?, 'CONTAINS')`
          ).run(id, algRow.id);
        }
      }
    }

    // Update dietary if provided
    if (Array.isArray(dietary)) {
      db.prepare(`DELETE FROM meal_dietary_restrictions WHERE mealId = ?`).run(id);
      for (const d of dietary) {
        const dRow = db
          .prepare(`SELECT id FROM dietary_restrictions WHERE LOWER(name) = ?`)
          .get(d.toLowerCase());
        if (dRow) {
          db.prepare(
            `INSERT OR IGNORE INTO meal_dietary_restrictions (mealId, dietaryId, verifiedByAdminId, reviewNotes, isVerified) VALUES (?, ?, ?, 'Reviewed on update', 1)`
          ).run(id, dRow.id, admin.id);
        }
      }
    }

    logAdminAction(admin.id, admin.email, 'UPDATE_MEAL', 'MEAL', id, {
      updatedFields: Object.keys(req.body),
    });

    const updated = getMealDetails(id);
    triggerBackgroundSupabaseSync();
    res.json(updated);
  } catch (error) {
    console.error('Error updating meal:', error);
    res.status(500).json({ error: 'Failed to update meal.' });
  }
});

/**
 * POST /api/admin/meals/:id/verify
 * Explicit administrator action to verify a DRAFT or FLAGGED listing
 */
router.post('/meals/:id/verify', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    const { notes } = req.body || {};

    const meal = getMealDetails(id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });

    // Validate state transition rule
    const transition = canTransitionStatus(meal.status, 'VERIFIED');
    if (!transition.valid) {
      return res.status(400).json({ error: transition.error });
    }

    // Validate verification completeness gate
    const prereq = validateVerificationPrerequisites({
      name: meal.name,
      price: meal.price,
      vendorId: meal.vendorId,
      ingredientsCount: (meal.ingredients || []).length,
      dietaryRestrictionsCount: (meal.dietaryRestrictions || []).length,
      verificationNotes: notes || meal.verificationNotes,
      verifierAdminId: admin.id,
    });

    if (!prereq.valid) {
      return res.status(400).json({
        error: `Verification incomplete: ${prereq.error}`,
      });
    }

    const now = new Date().toISOString();
    const verificationNotes =
      notes && notes.trim().length > 0
        ? notes.trim()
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

    triggerBackgroundSupabaseSync();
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
 * Transitions VERIFIED -> FLAGGED
 */
router.post('/meals/:id/flag', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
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
    const flagNote = `[FLAGGED by ${admin.displayName} on ${now.substring(0, 10)}]: ${reason.trim()}`;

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
      reason,
    });

    triggerBackgroundSupabaseSync();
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
 * Transitions to ARCHIVED
 */
router.post('/meals/:id/archive', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;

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

    triggerBackgroundSupabaseSync();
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
 * Transitions ARCHIVED -> DRAFT
 */
router.post('/meals/:id/reopen', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;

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

    triggerBackgroundSupabaseSync();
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
 * Permanently deletes a meal listing and logs the action
 */
router.delete('/meals/:id', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;

    const meal = db.prepare(`SELECT * FROM meals WHERE id = ?`).get(id);
    if (!meal) return res.status(404).json({ error: 'Meal not found.' });

    db.prepare(`DELETE FROM meals WHERE id = ?`).run(id);

    logAdminAction(admin.id, admin.email, 'DELETE_MEAL', 'MEAL', id, {
      name: meal.name,
      status: meal.status,
      vendorId: meal.vendorId,
    });

    triggerBackgroundSupabaseSync();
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
router.get('/reports', (req, res) => {
  try {
    const { status } = req.query;

    let whereClause = '1=1';
    const params = [];

    if (status && typeof status === 'string' && status !== 'ALL') {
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
 * Update status, adminNotes, optionally flag meal
 */
router.patch('/reports/:id', (req, res) => {
  try {
    const admin = req.adminUser;
    const { id } = req.params;
    const { status, adminNotes, flagMeal } = req.body;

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

    if (status && !validStatuses.includes(status)) {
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
      adminNotes !== undefined ? adminNotes : null,
      resolvedByAdminId,
      resolvedAt,
      id
    );

    // If administrator chose to flag the affected meal
    if (flagMeal) {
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

    triggerBackgroundSupabaseSync();
    res.json(updated);
  } catch (error) {
    console.error('Error updating report:', error);
    res.status(500).json({ error: 'Failed to update report.' });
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
  } catch (error) {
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
  } catch (error) {
    res.status(500).json({ error: error.message });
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
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
