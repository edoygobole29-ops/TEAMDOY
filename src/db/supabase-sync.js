import fs from 'fs';
import path from 'path';
import { supabaseAdmin, supabasePgPool, supabaseConfig } from './supabase.js';
import { db } from './database.js';

const UPLOADS_DIR = path.resolve(process.cwd(), '.data', 'uploads');
const VALID_PHOTO_FILENAME = /^meal-[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/i;
const EXT_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

let lastRemoteRefreshAt = 0;
let refreshInFlight = null;
let photosTableEnsured = false;

function assertNoError(result, context) {
  if (result?.error) {
    throw new Error(`${context}: ${result.error.message}`);
  }
  return result;
}

/**
 * Checks if Supabase has tables created and accessible (via service client or pooled PG)
 */
export async function checkSupabaseStatus() {
  if (supabaseAdmin) {
    try {
      const { error } = await supabaseAdmin.from('meals').select('id').limit(1);
      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.message?.includes('schema cache') ||
          error.message?.includes('relation') ||
          error.code === '42P01'
        ) {
          return {
            connected: true,
            hasTables: false,
            error: error.message,
            message:
              'Connected to Supabase project, but database tables are not yet created. Run docs/supabase_setup.sql in the Supabase SQL Editor.',
          };
        }
        return {
          connected: false,
          hasTables: false,
          error: error.message,
          message: `Supabase query error: ${error.message}`,
        };
      }
      return {
        connected: true,
        hasTables: true,
        message: 'Supabase tables are online and responding.',
      };
    } catch (err) {
      return {
        connected: false,
        hasTables: false,
        error: err.message,
        message: `Failed to connect to Supabase: ${err.message}`,
      };
    }
  }

  if (supabasePgPool) {
    try {
      await supabasePgPool.query('SELECT id FROM public.meals LIMIT 1');
      return {
        connected: true,
        hasTables: true,
        message: 'Supabase PostgreSQL pool is online and responding.',
      };
    } catch (err) {
      return {
        connected: false,
        hasTables: false,
        error: err.message,
        message: `Supabase PostgreSQL pool error: ${err.message}`,
      };
    }
  }

  return {
    connected: false,
    hasTables: false,
    message: supabaseConfig.isConfigured
      ? 'Set SUPABASE_SERVICE_ROLE_KEY or DATABASE_URL in server environment variables to enable backend sync.'
      : 'Supabase client is not configured.',
  };
}

function toIsoTimestamp(value, fallback = new Date().toISOString()) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? fallback : value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? value : new Date(ms).toISOString();
  }
  return fallback;
}

function toNullableIsoTimestamp(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? value : new Date(ms).toISOString();
  }
  return null;
}

function toEpochMs(value) {
  if (!value) return 0;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  const ms = Date.parse(String(value));
  return Number.isNaN(ms) ? 0 : ms;
}

let syncInFlight = null;
let syncPendingAgain = false;
let syncPendingPrune = false;

async function syncViaPgPool(pruneRemote = false) {
  const client = await supabasePgPool.connect();
  try {
    await client.query('BEGIN');

    // 1. Admins (resolve by lowercase email, scrub any legacy plaintext password_hash)
    const localAdmins = db.prepare(`SELECT * FROM admins`).all();
    const existingAdmins = await client.query(`SELECT id, email FROM public.admins`);
    const supaAdminByEmail = new Map(
      existingAdmins.rows.map((a) => [String(a.email).toLowerCase(), a.id])
    );
    const localToSupaAdminId = new Map();
    const activeSupaAdminIds = [];

    for (const a of localAdmins) {
      const emailKey = String(a.email).toLowerCase();
      const resolvedId = supaAdminByEmail.get(emailKey) || a.id;
      localToSupaAdminId.set(a.id, resolvedId);
      activeSupaAdminIds.push(resolvedId);
      await client.query(
        `INSERT INTO public.admins (id, google_subject_id, email, display_name, password_hash, role, created_at, updated_at)
         VALUES ($1, $2, $3, $4, NULL, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           email = EXCLUDED.email,
           display_name = EXCLUDED.display_name,
           password_hash = CASE
             WHEN public.admins.password_hash LIKE '$2%' OR public.admins.password_hash LIKE 'scrypt:%'
             THEN public.admins.password_hash
             ELSE NULL
           END,
           role = EXCLUDED.role,
           updated_at = EXCLUDED.updated_at`,
        [
          resolvedId,
          a.googleSubjectId || null,
          a.email,
          a.displayName,
          a.role || 'admin',
          a.createdAt,
          a.updatedAt,
        ]
      );
    }

    const mapAdminId = (localId) => (localId ? localToSupaAdminId.get(localId) || null : null);
    const primarySupaAdminId = activeSupaAdminIds[0] || null;

    // 2. Vendors
    const localVendors = db.prepare(`SELECT * FROM vendors`).all();
    const localVendorIds = localVendors.map((v) => v.id);
    for (const v of localVendors) {
      await client.query(
        `INSERT INTO public.vendors (id, name, location, description, contact_phone, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           location = EXCLUDED.location,
           description = EXCLUDED.description,
           contact_phone = EXCLUDED.contact_phone,
           updated_at = EXCLUDED.updated_at`,
        [v.id, v.name, v.location, v.description || null, v.contactPhone || null, v.createdAt, v.updatedAt]
      );
    }

    // 3. Dietary Restrictions & Allergens & Ingredients
    const localDietary = db.prepare(`SELECT * FROM dietary_restrictions`).all();
    const existingDiet = await client.query(`SELECT id, name FROM public.dietary_restrictions`);
    const dietMap = new Map(existingDiet.rows.map((r) => [String(r.name).toLowerCase(), r.id]));
    const localToSupaDietId = new Map();
    for (const d of localDietary) {
      const resolvedId = dietMap.get(String(d.name).toLowerCase()) || d.id;
      localToSupaDietId.set(d.id, resolvedId);
      await client.query(
        `INSERT INTO public.dietary_restrictions (id, name, description)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description`,
        [resolvedId, d.name, d.description || null]
      );
    }

    const localAllergens = db.prepare(`SELECT * FROM allergens`).all();
    const existingAlg = await client.query(`SELECT id, name FROM public.allergens`);
    const algMap = new Map(existingAlg.rows.map((r) => [String(r.name).toLowerCase(), r.id]));
    const localToSupaAlgId = new Map();
    for (const a of localAllergens) {
      const resolvedId = algMap.get(String(a.name).toLowerCase()) || a.id;
      localToSupaAlgId.set(a.id, resolvedId);
      await client.query(
        `INSERT INTO public.allergens (id, name, description)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description`,
        [resolvedId, a.name, a.description || null]
      );
    }

    const localIngs = db.prepare(`SELECT * FROM ingredients`).all();
    const existingIng = await client.query(`SELECT id, name FROM public.ingredients`);
    const ingMap = new Map(existingIng.rows.map((r) => [String(r.name).toLowerCase(), r.id]));
    const localToSupaIngId = new Map();
    for (const ing of localIngs) {
      const key = String(ing.name).trim().toLowerCase();
      let resolvedId = ingMap.get(key);
      if (!resolvedId) {
        resolvedId = ing.id;
        ingMap.set(key, resolvedId);
        await client.query(
          `INSERT INTO public.ingredients (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING`,
          [resolvedId, ing.name.trim()]
        );
      }
      localToSupaIngId.set(ing.id, resolvedId);
    }

    // 4. Meals (before pruning stale vendors)
    const localMeals = db.prepare(`SELECT * FROM meals`).all();
    const localMealIds = localMeals.map((m) => m.id);
    for (const m of localMeals) {
      await client.query(
        `INSERT INTO public.meals (
          id, vendor_id, name, description, price, image_url, status,
          verification_notes, verified_by_admin_id, verified_at, safety_notes,
          is_sample_seed, created_at, updated_at, archived_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        ON CONFLICT (id) DO UPDATE SET
          vendor_id = EXCLUDED.vendor_id,
          name = EXCLUDED.name,
          description = EXCLUDED.description,
          price = EXCLUDED.price,
          image_url = EXCLUDED.image_url,
          status = EXCLUDED.status,
          verification_notes = EXCLUDED.verification_notes,
          verified_by_admin_id = EXCLUDED.verified_by_admin_id,
          verified_at = EXCLUDED.verified_at,
          safety_notes = EXCLUDED.safety_notes,
          is_sample_seed = EXCLUDED.is_sample_seed,
          updated_at = EXCLUDED.updated_at,
          archived_at = EXCLUDED.archived_at`,
        [
          m.id,
          m.vendorId,
          m.name,
          m.description,
          m.price,
          m.imageUrl || null,
          m.status,
          m.verificationNotes || null,
          mapAdminId(m.verifiedByAdminId),
          m.verifiedAt || null,
          m.safetyNotes || null,
          m.isSampleSeed ?? 0,
          m.createdAt,
          m.updatedAt,
          m.archivedAt || null,
        ]
      );
    }

    // 5. Only prune remote meals/vendors when explicitly requested (e.g., admin seed-reset)
    if (pruneRemote) {
      if (localMealIds.length > 0) {
        await client.query(`DELETE FROM public.meals WHERE NOT (id = ANY($1::text[]))`, [localMealIds]);
      }
      if (localVendorIds.length > 0) {
        await client.query(`DELETE FROM public.vendors WHERE NOT (id = ANY($1::text[]))`, [localVendorIds]);
      }
    }

    // 6. Sync junction tables
    if (localMealIds.length > 0) {
      await client.query(`DELETE FROM public.meal_ingredients WHERE meal_id = ANY($1::text[])`, [localMealIds]);
      for (const r of db.prepare(`SELECT * FROM meal_ingredients`).all()) {
        const sid = localToSupaIngId.get(r.ingredientId);
        if (sid) {
          await client.query(
            `INSERT INTO public.meal_ingredients (meal_id, ingredient_id, is_key_ingredient)
             VALUES ($1, $2, $3) ON CONFLICT (meal_id, ingredient_id) DO NOTHING`,
            [r.mealId, sid, r.isKeyIngredient ?? 0]
          );
        }
      }

      await client.query(`DELETE FROM public.meal_allergens WHERE meal_id = ANY($1::text[])`, [localMealIds]);
      for (const r of db.prepare(`SELECT * FROM meal_allergens`).all()) {
        const sid = localToSupaAlgId.get(r.allergenId);
        if (sid) {
          await client.query(
            `INSERT INTO public.meal_allergens (meal_id, allergen_id, severity)
             VALUES ($1, $2, $3) ON CONFLICT (meal_id, allergen_id) DO NOTHING`,
            [r.mealId, sid, r.severity || 'CONTAINS']
          );
        }
      }

      await client.query(`DELETE FROM public.meal_dietary_restrictions WHERE meal_id = ANY($1::text[])`, [localMealIds]);
      for (const r of db.prepare(`SELECT * FROM meal_dietary_restrictions`).all()) {
        const sid = localToSupaDietId.get(r.dietaryId);
        if (sid) {
          await client.query(
            `INSERT INTO public.meal_dietary_restrictions (meal_id, dietary_id, verified_by_admin_id, review_notes, is_verified)
             VALUES ($1, $2, $3, $4, $5) ON CONFLICT (meal_id, dietary_id) DO NOTHING`,
            [r.mealId, sid, mapAdminId(r.verifiedByAdminId), r.reviewNotes || null, r.isVerified ?? 1]
          );
        }
      }
    }

    // 7. Reports, Choices, Audit Logs
    const localReports = db.prepare(`SELECT * FROM meal_reports`).all();
    for (const r of localReports) {
      await client.query(
        `INSERT INTO public.meal_reports (
          id, reference_code, meal_id, category, description, optional_contact,
          status, admin_notes, resolved_by_admin_id, resolved_at, submitted_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          admin_notes = EXCLUDED.admin_notes,
          resolved_by_admin_id = EXCLUDED.resolved_by_admin_id,
          resolved_at = EXCLUDED.resolved_at`,
        [
          r.id,
          r.referenceCode,
          r.mealId,
          r.category,
          r.description,
          r.optionalContact || null,
          r.status,
          r.adminNotes || null,
          mapAdminId(r.resolvedByAdminId),
          r.resolvedAt || null,
          r.submittedAt,
        ]
      );
    }

    const localChoices = db.prepare(`SELECT * FROM meal_choices`).all();
    for (const c of localChoices) {
      await client.query(
        `INSERT INTO public.meal_choices (id, meal_id, dedup_token, created_at)
         VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`,
        [c.id, c.mealId, c.dedupToken || null, c.createdAt]
      );
    }

    const localAuditLogs = db.prepare(`SELECT * FROM admin_audit_logs`).all();
    for (const l of localAuditLogs) {
      let details = {};
      try {
        details = typeof l.changeDetails === 'string' ? JSON.parse(l.changeDetails) : l.changeDetails || {};
      } catch (_e) {
        details = { raw: String(l.changeDetails) };
      }
      await client.query(
        `INSERT INTO public.admin_audit_logs (id, admin_id, admin_email, action, entity_type, entity_id, change_details, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
         ON CONFLICT (id) DO UPDATE SET
           admin_id = EXCLUDED.admin_id,
           admin_email = EXCLUDED.admin_email`,
        [
          l.id,
          mapAdminId(l.adminId) || l.adminId,
          l.adminEmail,
          l.action,
          l.entityType,
          l.entityId,
          JSON.stringify(details),
          l.createdAt,
        ]
      );
    }

    // 8. Reassign legacy FK references and prune stale admin rows from Supabase
    if (activeSupaAdminIds.length > 0 && primarySupaAdminId) {
      await client.query(
        `UPDATE public.meals SET verified_by_admin_id = $1 WHERE verified_by_admin_id IS NOT NULL AND NOT (verified_by_admin_id = ANY($2::text[]))`,
        [primarySupaAdminId, activeSupaAdminIds]
      );
      await client.query(
        `UPDATE public.meal_dietary_restrictions SET verified_by_admin_id = $1 WHERE verified_by_admin_id IS NOT NULL AND NOT (verified_by_admin_id = ANY($2::text[]))`,
        [primarySupaAdminId, activeSupaAdminIds]
      );
      await client.query(
        `UPDATE public.meal_reports SET resolved_by_admin_id = $1 WHERE resolved_by_admin_id IS NOT NULL AND NOT (resolved_by_admin_id = ANY($2::text[]))`,
        [primarySupaAdminId, activeSupaAdminIds]
      );
      await client.query(
        `UPDATE public.admin_audit_logs SET admin_id = $1 WHERE admin_id IS NOT NULL AND NOT (admin_id = ANY($2::text[]))`,
        [primarySupaAdminId, activeSupaAdminIds]
      );
      await client.query(
        `DELETE FROM public.admins WHERE NOT (id = ANY($1::text[]))`,
        [activeSupaAdminIds]
      );
    }

    await client.query('COMMIT');
    return {
      success: true,
      vendorsSynced: localVendors.length,
      mealsSynced: localMeals.length,
      reportsSynced: localReports.length,
      choicesSynced: localChoices.length,
      message: `Successfully synchronized ${localVendors.length} vendors, ${localMeals.length} meals, ${localReports.length} reports, and ${localChoices.length} choices to Supabase PostgreSQL.`,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Full mirror from local SQLite database to Supabase
 */
async function runSingleSyncToSupabase(pruneRemote = false) {
  const status = await checkSupabaseStatus();
  if (!status.connected || !status.hasTables) {
    return {
      success: false,
      message: status.message,
    };
  }

  try {
      if (!supabaseAdmin && supabasePgPool) {
        return await syncViaPgPool(pruneRemote);
      }

      // 1. Sync Admins (preserve valid bcrypt/scrypt hashes in Supabase; scrub plaintext)
      const localAdmins = db.prepare(`SELECT * FROM admins`).all();
      const existingSupaAdminsRes = assertNoError(
        await supabaseAdmin.from('admins').select('id, email, password_hash'),
        'Fetch Supabase admins'
      );
      const supaAdminByEmail = new Map(
        (existingSupaAdminsRes.data || []).map((a) => [String(a.email).toLowerCase(), a.id])
      );
      const supaHashById = new Map(
        (existingSupaAdminsRes.data || []).map((a) => [a.id, a.password_hash || null])
      );
      const localToSupaAdminId = new Map();
      const adminsToUpsert = [];

      for (const a of localAdmins) {
        const emailKey = String(a.email).toLowerCase();
        const resolvedId = supaAdminByEmail.get(emailKey) || a.id;
        localToSupaAdminId.set(a.id, resolvedId);
        const existingHash = supaHashById.get(resolvedId);
        const safeHash =
          typeof existingHash === 'string' &&
          (existingHash.startsWith('$2') || existingHash.startsWith('scrypt:'))
            ? existingHash
            : null;
        adminsToUpsert.push({
          id: resolvedId,
          google_subject_id: a.googleSubjectId || null,
          email: a.email,
          display_name: a.displayName,
          password_hash: safeHash,
          role: a.role || 'admin',
          created_at: a.createdAt,
          updated_at: a.updatedAt,
        });
      }

      if (adminsToUpsert.length > 0) {
        assertNoError(
          await supabaseAdmin.from('admins').upsert(adminsToUpsert, { onConflict: 'id' }),
          'Upsert admins'
        );
      }

      const mapAdminId = (localId) => {
        if (!localId) return null;
        return localToSupaAdminId.get(localId) || null;
      };
      const activeSupaAdminIds = new Set(adminsToUpsert.map((a) => a.id));
      const primarySupaAdminId = adminsToUpsert[0]?.id || null;

      // 2. Sync Vendors
      const localVendors = db.prepare(`SELECT * FROM vendors`).all();
      const localVendorIds = new Set(localVendors.map((v) => v.id));
      if (localVendors.length > 0) {
        const vendorRows = localVendors.map((v) => ({
          id: v.id,
          name: v.name,
          location: v.location,
          description: v.description || null,
          contact_phone: v.contactPhone || null,
          created_at: v.createdAt,
          updated_at: v.updatedAt,
        }));
        assertNoError(
          await supabaseAdmin.from('vendors').upsert(vendorRows, { onConflict: 'id' }),
          'Upsert vendors'
        );
      }

      // 3. Sync Dietary Restrictions
      const localDietary = db.prepare(`SELECT * FROM dietary_restrictions`).all();
      const existingSupaDietaryRes = assertNoError(
        await supabaseAdmin.from('dietary_restrictions').select('id, name'),
        'Fetch Supabase dietary_restrictions'
      );
      const supaDietaryByName = new Map(
        (existingSupaDietaryRes.data || []).map((d) => [String(d.name).toLowerCase(), d.id])
      );
      const localToSupaDietaryId = new Map();
      const dietaryToUpsert = [];
      for (const d of localDietary) {
        const resolvedId = supaDietaryByName.get(String(d.name).toLowerCase()) || d.id;
        localToSupaDietaryId.set(d.id, resolvedId);
        dietaryToUpsert.push({
          id: resolvedId,
          name: d.name,
          description: d.description || null,
        });
      }
      if (dietaryToUpsert.length > 0) {
        assertNoError(
          await supabaseAdmin
            .from('dietary_restrictions')
            .upsert(dietaryToUpsert, { onConflict: 'id' }),
          'Upsert dietary_restrictions'
        );
      }

      // 4. Sync Allergens
      const localAllergens = db.prepare(`SELECT * FROM allergens`).all();
      const existingSupaAllergensRes = assertNoError(
        await supabaseAdmin.from('allergens').select('id, name'),
        'Fetch Supabase allergens'
      );
      const supaAllergenByName = new Map(
        (existingSupaAllergensRes.data || []).map((a) => [String(a.name).toLowerCase(), a.id])
      );
      const localToSupaAllergenId = new Map();
      const allergensToUpsert = [];
      for (const a of localAllergens) {
        const resolvedId = supaAllergenByName.get(String(a.name).toLowerCase()) || a.id;
        localToSupaAllergenId.set(a.id, resolvedId);
        allergensToUpsert.push({
          id: resolvedId,
          name: a.name,
          description: a.description || null,
        });
      }
      if (allergensToUpsert.length > 0) {
        assertNoError(
          await supabaseAdmin.from('allergens').upsert(allergensToUpsert, { onConflict: 'id' }),
          'Upsert allergens'
        );
      }

      // 5. Sync Ingredients
      const localIngredients = db.prepare(`SELECT * FROM ingredients`).all();
      const existingSupaIngsRes = assertNoError(
        await supabaseAdmin.from('ingredients').select('id, name'),
        'Fetch Supabase ingredients'
      );
      const supaIngByName = new Map(
        (existingSupaIngsRes.data || []).map((i) => [String(i.name).toLowerCase(), i.id])
      );
      const localToSupaIngId = new Map();
      const ingredientsToInsert = [];
      for (const ing of localIngredients) {
        const key = String(ing.name).trim().toLowerCase();
        const existingId = supaIngByName.get(key);
        if (existingId) {
          localToSupaIngId.set(ing.id, existingId);
        } else {
          supaIngByName.set(key, ing.id);
          localToSupaIngId.set(ing.id, ing.id);
          ingredientsToInsert.push({
            id: ing.id,
            name: ing.name.trim(),
          });
        }
      }
      if (ingredientsToInsert.length > 0) {
        assertNoError(
          await supabaseAdmin.from('ingredients').upsert(ingredientsToInsert, { onConflict: 'id' }),
          'Upsert ingredients'
        );
      }

      // 6. Sync Meals
      const localMeals = db.prepare(`SELECT * FROM meals`).all();
      const localMealIds = new Set(localMeals.map((m) => m.id));
      if (localMeals.length > 0) {
        const mealRows = localMeals.map((m) => ({
          id: m.id,
          vendor_id: m.vendorId,
          name: m.name,
          description: m.description,
          price: m.price,
          image_url: m.imageUrl || null,
          status: m.status,
          verification_notes: m.verificationNotes || null,
          verified_by_admin_id: mapAdminId(m.verifiedByAdminId),
          verified_at: m.verifiedAt || null,
          safety_notes: m.safetyNotes || null,
          is_sample_seed: m.isSampleSeed ?? 0,
          created_at: m.createdAt,
          updated_at: m.updatedAt,
          archived_at: m.archivedAt || null,
        }));
        assertNoError(
          await supabaseAdmin.from('meals').upsert(mealRows, { onConflict: 'id' }),
          'Upsert meals'
        );
      }

      // 7. Only prune remote meals/vendors when explicitly requested (e.g., admin seed-reset)
      let staleMealIds = [];
      let staleVendorIds = [];
      if (pruneRemote) {
        const existingSupaMealsRes = assertNoError(
          await supabaseAdmin.from('meals').select('id'),
          'Fetch Supabase meal IDs'
        );
        staleMealIds = (existingSupaMealsRes.data || [])
          .map((m) => m.id)
          .filter((id) => !localMealIds.has(id));
        if (staleMealIds.length > 0) {
          assertNoError(
            await supabaseAdmin.from('meals').delete().in('id', staleMealIds),
            'Delete stale meals'
          );
        }

        const existingSupaVendorsRes = assertNoError(
          await supabaseAdmin.from('vendors').select('id'),
          'Fetch Supabase vendor IDs'
        );
        staleVendorIds = (existingSupaVendorsRes.data || [])
          .map((v) => v.id)
          .filter((id) => !localVendorIds.has(id));
        if (staleVendorIds.length > 0) {
          assertNoError(
            await supabaseAdmin.from('vendors').delete().in('id', staleVendorIds),
            'Delete stale vendors'
          );
        }
      }

      // 8. Sync Junctions
      const mealIdList = Array.from(localMealIds);
      if (mealIdList.length > 0) {
        assertNoError(
          await supabaseAdmin.from('meal_ingredients').delete().in('meal_id', mealIdList),
          'Clear meal_ingredients'
        );
        const localMealIngr = db.prepare(`SELECT * FROM meal_ingredients`).all();
        if (localMealIngr.length > 0) {
          const rows = localMealIngr
            .filter((r) => localToSupaIngId.has(r.ingredientId))
            .map((r) => ({
              meal_id: r.mealId,
              ingredient_id: localToSupaIngId.get(r.ingredientId),
              is_key_ingredient: r.isKeyIngredient ?? 0,
            }));
          if (rows.length > 0) {
            assertNoError(
              await supabaseAdmin
                .from('meal_ingredients')
                .upsert(rows, { onConflict: 'meal_id,ingredient_id' }),
              'Upsert meal_ingredients'
            );
          }
        }

        assertNoError(
          await supabaseAdmin.from('meal_allergens').delete().in('meal_id', mealIdList),
          'Clear meal_allergens'
        );
        const localMealAller = db.prepare(`SELECT * FROM meal_allergens`).all();
        if (localMealAller.length > 0) {
          const rows = localMealAller
            .filter((r) => localToSupaAllergenId.has(r.allergenId))
            .map((r) => ({
              meal_id: r.mealId,
              allergen_id: localToSupaAllergenId.get(r.allergenId),
              severity: r.severity || 'CONTAINS',
            }));
          if (rows.length > 0) {
            assertNoError(
              await supabaseAdmin
                .from('meal_allergens')
                .upsert(rows, { onConflict: 'meal_id,allergen_id' }),
              'Upsert meal_allergens'
            );
          }
        }

        assertNoError(
          await supabaseAdmin.from('meal_dietary_restrictions').delete().in('meal_id', mealIdList),
          'Clear meal_dietary_restrictions'
        );
        const localMealDiet = db.prepare(`SELECT * FROM meal_dietary_restrictions`).all();
        if (localMealDiet.length > 0) {
          const rows = localMealDiet
            .filter((r) => localToSupaDietaryId.has(r.dietaryId))
            .map((r) => ({
              meal_id: r.mealId,
              dietary_id: localToSupaDietaryId.get(r.dietaryId),
              verified_by_admin_id: mapAdminId(r.verifiedByAdminId),
              review_notes: r.reviewNotes || null,
              is_verified: r.isVerified ?? 1,
            }));
          if (rows.length > 0) {
            assertNoError(
              await supabaseAdmin
                .from('meal_dietary_restrictions')
                .upsert(rows, { onConflict: 'meal_id,dietary_id' }),
              'Upsert meal_dietary_restrictions'
            );
          }
        }
      }

      // 9. Reports, Choices, Audit Logs
      const localReports = db.prepare(`SELECT * FROM meal_reports`).all();
      if (localReports.length > 0) {
        const reportRows = localReports.map((r) => ({
          id: r.id,
          reference_code: r.referenceCode,
          meal_id: r.mealId,
          category: r.category,
          description: r.description,
          optional_contact: r.optionalContact || null,
          status: r.status,
          admin_notes: r.adminNotes || null,
          resolved_by_admin_id: mapAdminId(r.resolvedByAdminId),
          resolved_at: r.resolvedAt || null,
          submitted_at: r.submittedAt,
        }));
        assertNoError(
          await supabaseAdmin.from('meal_reports').upsert(reportRows, { onConflict: 'id' }),
          'Upsert meal_reports'
        );
      }

      const localChoices = db.prepare(`SELECT * FROM meal_choices`).all();
      if (localChoices.length > 0) {
        const choiceRows = localChoices.map((c) => ({
          id: c.id,
          meal_id: c.mealId,
          dedup_token: c.dedupToken || null,
          created_at: c.createdAt,
        }));
        assertNoError(
          await supabaseAdmin.from('meal_choices').upsert(choiceRows, { onConflict: 'id' }),
          'Upsert meal_choices'
        );
      }

      const localAuditLogs = db.prepare(`SELECT * FROM admin_audit_logs`).all();
      if (localAuditLogs.length > 0) {
        const auditRows = localAuditLogs.map((l) => {
          let details = {};
          try {
            details = typeof l.changeDetails === 'string' ? JSON.parse(l.changeDetails) : l.changeDetails || {};
          } catch (_e) {
            details = { raw: String(l.changeDetails) };
          }
          return {
            id: l.id,
            admin_id: mapAdminId(l.adminId) || l.adminId,
            admin_email: l.adminEmail,
            action: l.action,
            entity_type: l.entityType,
            entity_id: l.entityId,
            change_details: details,
            created_at: l.createdAt,
          };
        });
        assertNoError(
          await supabaseAdmin.from('admin_audit_logs').upsert(auditRows, { onConflict: 'id' }),
          'Upsert admin_audit_logs'
        );
      }

      // 10. Reassign legacy FK references and prune stale admin rows from Supabase
      const staleAdminIds = (existingSupaAdminsRes.data || [])
        .map((a) => a.id)
        .filter((id) => !activeSupaAdminIds.has(id));

      if (staleAdminIds.length > 0 && primarySupaAdminId) {
        assertNoError(
          await supabaseAdmin
            .from('meals')
            .update({ verified_by_admin_id: primarySupaAdminId })
            .in('verified_by_admin_id', staleAdminIds),
          'Reassign stale meal verifiers'
        );
        assertNoError(
          await supabaseAdmin
            .from('meal_dietary_restrictions')
            .update({ verified_by_admin_id: primarySupaAdminId })
            .in('verified_by_admin_id', staleAdminIds),
          'Reassign stale dietary verifiers'
        );
        assertNoError(
          await supabaseAdmin
            .from('meal_reports')
            .update({ resolved_by_admin_id: primarySupaAdminId })
            .in('resolved_by_admin_id', staleAdminIds),
          'Reassign stale report resolvers'
        );
        assertNoError(
          await supabaseAdmin
            .from('admin_audit_logs')
            .update({ admin_id: primarySupaAdminId })
            .in('admin_id', staleAdminIds),
          'Reassign stale audit log admins'
        );
        assertNoError(
          await supabaseAdmin.from('admins').delete().in('id', staleAdminIds),
          'Delete stale admins'
        );
      }

      return {
        success: true,
        vendorsSynced: localVendors.length,
        vendorsRemoved: staleVendorIds.length,
        mealsSynced: localMeals.length,
        mealsRemoved: staleMealIds.length,
        reportsSynced: localReports.length,
        choicesSynced: localChoices.length,
        message: `Successfully synchronized ${localVendors.length} vendors, ${localMeals.length} meals, ${localReports.length} reports, and ${localChoices.length} choices to Supabase.`,
      };
    } catch (err) {
      console.error('Error synchronizing with Supabase:', err);
      return {
        success: false,
        error: err.message,
        message: `Failed to sync records with Supabase: ${err.message}`,
      };
    }
}

/**
 * Full mirror from local SQLite database to Supabase.
 * Queues one follow-up pass if called while a sync is already in flight so
 * rapid sequential admin mutations are never dropped.
 */
export async function syncLocalToSupabase(options = {}) {
  const { pruneRemote = false } = options;
  if (syncInFlight) {
    syncPendingAgain = true;
    syncPendingPrune = syncPendingPrune || pruneRemote;
    return syncInFlight;
  }

  syncInFlight = (async () => {
    let currentPrune = pruneRemote;
    let lastResult = null;
    do {
      syncPendingAgain = false;
      syncPendingPrune = false;
      lastResult = await runSingleSyncToSupabase(currentPrune);
      if (lastResult?.success) {
        lastRemoteRefreshAt = Date.now();
      }
      currentPrune = syncPendingPrune;
    } while (syncPendingAgain);
    return lastResult;
  })();

  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

/**
 * Explicitly deletes a single meal from Supabase when deleted by an admin
 */
export async function deleteMealFromSupabase(mealId) {
  if (!mealId || (!supabaseAdmin && !supabasePgPool)) return;
  try {
    if (supabaseAdmin) {
      const { error } = await supabaseAdmin.from('meals').delete().eq('id', mealId);
      if (error) {
        console.warn('Supabase meal delete warning:', error.message);
      }
      return;
    }
    if (supabasePgPool) {
      await supabasePgPool.query(`DELETE FROM public.meals WHERE id = $1`, [mealId]);
    }
  } catch (err) {
    console.warn('Supabase meal delete warning:', err?.message || err);
  }
}

/**
 * Restores meals, vendors, choices, reports, and audit logs from Supabase into local SQLite
 * on startup so container restarts never lose user-created menus or overwrite Supabase.
 */
export async function restoreFromSupabaseToLocal(options = {}) {
  const { preferRemote = false } = options;
  const status = await checkSupabaseStatus();
  if (!status.connected || !status.hasTables) {
    return { success: false, restoredMeals: 0, remoteMealCount: 0, message: status.message };
  }

  try {
    let remote = null;

    if (supabaseAdmin) {
      const [
        vendorsRes,
        ingredientsRes,
        allergensRes,
        dietaryRes,
        mealsRes,
        mealIngsRes,
        mealAlgsRes,
        mealDietRes,
        reportsRes,
        choicesRes,
        auditRes,
      ] = await Promise.all([
        supabaseAdmin.from('vendors').select('*'),
        supabaseAdmin.from('ingredients').select('*'),
        supabaseAdmin.from('allergens').select('*'),
        supabaseAdmin.from('dietary_restrictions').select('*'),
        supabaseAdmin.from('meals').select('*'),
        supabaseAdmin.from('meal_ingredients').select('*'),
        supabaseAdmin.from('meal_allergens').select('*'),
        supabaseAdmin.from('meal_dietary_restrictions').select('*'),
        supabaseAdmin.from('meal_reports').select('*'),
        supabaseAdmin.from('meal_choices').select('*'),
        supabaseAdmin.from('admin_audit_logs').select('*'),
      ]);

      remote = {
        vendors: assertNoError(vendorsRes, 'Restore vendors').data || [],
        ingredients: assertNoError(ingredientsRes, 'Restore ingredients').data || [],
        allergens: assertNoError(allergensRes, 'Restore allergens').data || [],
        dietary: assertNoError(dietaryRes, 'Restore dietary_restrictions').data || [],
        meals: assertNoError(mealsRes, 'Restore meals').data || [],
        mealIngredients: assertNoError(mealIngsRes, 'Restore meal_ingredients').data || [],
        mealAllergens: assertNoError(mealAlgsRes, 'Restore meal_allergens').data || [],
        mealDietary: assertNoError(mealDietRes, 'Restore meal_dietary_restrictions').data || [],
        reports: assertNoError(reportsRes, 'Restore meal_reports').data || [],
        choices: assertNoError(choicesRes, 'Restore meal_choices').data || [],
        auditLogs: assertNoError(auditRes, 'Restore admin_audit_logs').data || [],
      };
    } else if (supabasePgPool) {
      const [
        vendorsRes,
        ingredientsRes,
        allergensRes,
        dietaryRes,
        mealsRes,
        mealIngsRes,
        mealAlgsRes,
        mealDietRes,
        reportsRes,
        choicesRes,
        auditRes,
      ] = await Promise.all([
        supabasePgPool.query('SELECT * FROM public.vendors'),
        supabasePgPool.query('SELECT * FROM public.ingredients'),
        supabasePgPool.query('SELECT * FROM public.allergens'),
        supabasePgPool.query('SELECT * FROM public.dietary_restrictions'),
        supabasePgPool.query('SELECT * FROM public.meals'),
        supabasePgPool.query('SELECT * FROM public.meal_ingredients'),
        supabasePgPool.query('SELECT * FROM public.meal_allergens'),
        supabasePgPool.query('SELECT * FROM public.meal_dietary_restrictions'),
        supabasePgPool.query('SELECT * FROM public.meal_reports'),
        supabasePgPool.query('SELECT * FROM public.meal_choices'),
        supabasePgPool.query('SELECT * FROM public.admin_audit_logs'),
      ]);

      remote = {
        vendors: vendorsRes.rows || [],
        ingredients: ingredientsRes.rows || [],
        allergens: allergensRes.rows || [],
        dietary: dietaryRes.rows || [],
        meals: mealsRes.rows || [],
        mealIngredients: mealIngsRes.rows || [],
        mealAllergens: mealAlgsRes.rows || [],
        mealDietary: mealDietRes.rows || [],
        reports: reportsRes.rows || [],
        choices: choicesRes.rows || [],
        auditLogs: auditRes.rows || [],
      };
    }

    if (!remote || remote.meals.length === 0) {
      return {
        success: true,
        restoredMeals: 0,
        remoteMealCount: remote?.meals?.length || 0,
      };
    }

    const primaryAdmin = db.prepare(`SELECT id FROM admins LIMIT 1`).get();
    const fallbackAdminId = primaryAdmin?.id || null;
    const localAdminIds = new Set(
      db
        .prepare(`SELECT id FROM admins`)
        .all()
        .map((a) => a.id)
    );
    const resolveLocalAdminId = (id) =>
      id && localAdminIds.has(id) ? id : fallbackAdminId;

    let restoredMeals = 0;

    db.transaction(() => {
      // 1. Vendors
      const localVendorUpdatedMap = new Map(
        db
          .prepare(`SELECT id, updatedAt FROM vendors`)
          .all()
          .map((v) => [v.id, v.updatedAt])
      );
      const upsertVendor = db.prepare(`
        INSERT INTO vendors (id, name, location, description, contactPhone, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          location = excluded.location,
          description = excluded.description,
          contactPhone = excluded.contactPhone,
          updatedAt = excluded.updatedAt
      `);
      for (const v of remote.vendors) {
        const createdAt = toIsoTimestamp(v.created_at);
        const updatedAt = toIsoTimestamp(v.updated_at, createdAt);
        const localVendorUpdatedAt = localVendorUpdatedMap.get(v.id);
        if (
          preferRemote ||
          !localVendorUpdatedAt ||
          toEpochMs(updatedAt) >= toEpochMs(localVendorUpdatedAt)
        ) {
          upsertVendor.run(
            v.id,
            v.name,
            v.location,
            v.description || null,
            v.contact_phone || null,
            createdAt,
            updatedAt
          );
        }
      }

      // 2. Reference tables mapped by lowercase name
      const ingIdMap = new Map();
      const localIngs = db.prepare(`SELECT id, name FROM ingredients`).all();
      const localIngByName = new Map(localIngs.map((i) => [i.name.trim().toLowerCase(), i.id]));
      const insertIng = db.prepare(`INSERT OR IGNORE INTO ingredients (id, name) VALUES (?, ?)`);
      for (const ing of remote.ingredients) {
        const key = String(ing.name || '').trim().toLowerCase();
        if (!key) continue;
        let localId = localIngByName.get(key);
        if (!localId) {
          localId = ing.id;
          insertIng.run(localId, String(ing.name).trim());
          localIngByName.set(key, localId);
        }
        ingIdMap.set(ing.id, localId);
      }

      const algIdMap = new Map();
      const localAlgs = db.prepare(`SELECT id, name FROM allergens`).all();
      const localAlgByName = new Map(localAlgs.map((a) => [a.name.trim().toLowerCase(), a.id]));
      const insertAlg = db.prepare(
        `INSERT OR IGNORE INTO allergens (id, name, description) VALUES (?, ?, ?)`
      );
      for (const a of remote.allergens) {
        const key = String(a.name || '').trim().toLowerCase();
        if (!key) continue;
        let localId = localAlgByName.get(key);
        if (!localId) {
          localId = a.id;
          insertAlg.run(localId, String(a.name).trim(), a.description || null);
          localAlgByName.set(key, localId);
        }
        algIdMap.set(a.id, localId);
      }

      const dietIdMap = new Map();
      const localDiets = db.prepare(`SELECT id, name FROM dietary_restrictions`).all();
      const localDietByName = new Map(localDiets.map((d) => [d.name.trim().toLowerCase(), d.id]));
      const insertDiet = db.prepare(
        `INSERT OR IGNORE INTO dietary_restrictions (id, name, description) VALUES (?, ?, ?)`
      );
      for (const d of remote.dietary) {
        const key = String(d.name || '').trim().toLowerCase();
        if (!key) continue;
        let localId = localDietByName.get(key);
        if (!localId) {
          localId = d.id;
          insertDiet.run(localId, String(d.name).trim(), d.description || null);
          localDietByName.set(key, localId);
        }
        dietIdMap.set(d.id, localId);
      }

      // 3. Meals (insert missing meals and update stale local meals from Supabase)
      const localMealUpdatedMap = new Map(
        db
          .prepare(`SELECT id, updatedAt FROM meals`)
          .all()
          .map((m) => [m.id, m.updatedAt])
      );
      const localVendorIds = new Set(
        db
          .prepare(`SELECT id FROM vendors`)
          .all()
          .map((v) => v.id)
      );

      const upsertMeal = db.prepare(`
        INSERT INTO meals (
          id, vendorId, name, description, price, imageUrl, status,
          verificationNotes, verifiedByAdminId, verifiedAt, safetyNotes,
          isSampleSeed, createdAt, updatedAt, archivedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          vendorId = excluded.vendorId,
          name = excluded.name,
          description = excluded.description,
          price = excluded.price,
          imageUrl = excluded.imageUrl,
          status = excluded.status,
          verificationNotes = excluded.verificationNotes,
          verifiedByAdminId = excluded.verifiedByAdminId,
          verifiedAt = excluded.verifiedAt,
          safetyNotes = excluded.safetyNotes,
          isSampleSeed = excluded.isSampleSeed,
          updatedAt = excluded.updatedAt,
          archivedAt = excluded.archivedAt
      `);

      const restoredOrUpdatedMealIds = new Set();

      for (const m of remote.meals) {
        if (!localVendorIds.has(m.vendor_id)) continue;
        const createdAt = toIsoTimestamp(m.created_at);
        const updatedAt = toIsoTimestamp(m.updated_at, createdAt);
        const verifiedAt = toNullableIsoTimestamp(m.verified_at);
        const archivedAt = toNullableIsoTimestamp(m.archived_at);
        const localUpdatedAt = localMealUpdatedMap.get(m.id);

        if (
          preferRemote ||
          !localUpdatedAt ||
          toEpochMs(updatedAt) >= toEpochMs(localUpdatedAt)
        ) {
          upsertMeal.run(
            m.id,
            m.vendor_id,
            m.name,
            m.description ?? '',
            Number(m.price ?? 0),
            m.image_url || null,
            m.status || 'DRAFT',
            m.verification_notes || null,
            m.verified_by_admin_id ? resolveLocalAdminId(m.verified_by_admin_id) : null,
            verifiedAt,
            m.safety_notes || null,
            m.is_sample_seed ?? 0,
            createdAt,
            updatedAt,
            archivedAt
          );
          restoredOrUpdatedMealIds.add(m.id);
          if (!localUpdatedAt) {
            restoredMeals += 1;
          }
        }
      }

      if (preferRemote) {
        const remoteMealIdSet = new Set(remote.meals.map((m) => m.id));
        const deleteLocalMeal = db.prepare(`DELETE FROM meals WHERE id = ?`);
        for (const [localId] of localMealUpdatedMap) {
          if (!remoteMealIdSet.has(localId)) {
            deleteLocalMeal.run(localId);
          }
        }
      }

      // 4. Junctions for restored/updated meals
      if (restoredOrUpdatedMealIds.size > 0) {
        const clearIng = db.prepare(`DELETE FROM meal_ingredients WHERE mealId = ?`);
        const insertMealIng = db.prepare(
          `INSERT OR IGNORE INTO meal_ingredients (mealId, ingredientId, isKeyIngredient) VALUES (?, ?, ?)`
        );
        const clearAlg = db.prepare(`DELETE FROM meal_allergens WHERE mealId = ?`);
        const insertMealAlg = db.prepare(
          `INSERT OR IGNORE INTO meal_allergens (mealId, allergenId, severity) VALUES (?, ?, ?)`
        );
        const clearDiet = db.prepare(`DELETE FROM meal_dietary_restrictions WHERE mealId = ?`);
        const insertMealDiet = db.prepare(
          `INSERT OR IGNORE INTO meal_dietary_restrictions (mealId, dietaryId, verifiedByAdminId, reviewNotes, isVerified) VALUES (?, ?, ?, ?, ?)`
        );

        for (const mealId of restoredOrUpdatedMealIds) {
          clearIng.run(mealId);
          clearAlg.run(mealId);
          clearDiet.run(mealId);
        }

        for (const r of remote.mealIngredients) {
          if (!restoredOrUpdatedMealIds.has(r.meal_id)) continue;
          const localIngId = ingIdMap.get(r.ingredient_id);
          if (localIngId) {
            insertMealIng.run(r.meal_id, localIngId, r.is_key_ingredient ?? 0);
          }
        }

        for (const r of remote.mealAllergens) {
          if (!restoredOrUpdatedMealIds.has(r.meal_id)) continue;
          const localAlgId = algIdMap.get(r.allergen_id);
          if (localAlgId) {
            insertMealAlg.run(r.meal_id, localAlgId, r.severity || 'CONTAINS');
          }
        }

        for (const r of remote.mealDietary) {
          if (!restoredOrUpdatedMealIds.has(r.meal_id)) continue;
          const localDietId = dietIdMap.get(r.dietary_id);
          if (localDietId) {
            insertMealDiet.run(
              r.meal_id,
              localDietId,
              r.verified_by_admin_id ? resolveLocalAdminId(r.verified_by_admin_id) : null,
              r.review_notes || null,
              r.is_verified ?? 1
            );
          }
        }
      }

      // 5. Choices, Reports, Audit logs (insert if missing locally)
      const currentMealIds = new Set(
        db
          .prepare(`SELECT id FROM meals`)
          .all()
          .map((m) => m.id)
      );

      if (preferRemote) {
        const remoteChoiceIdSet = new Set(remote.choices.map((c) => c.id));
        const localChoices = db.prepare(`SELECT id FROM meal_choices`).all();
        const deleteLocalChoice = db.prepare(`DELETE FROM meal_choices WHERE id = ?`);
        for (const c of localChoices) {
          if (!remoteChoiceIdSet.has(c.id)) {
            deleteLocalChoice.run(c.id);
          }
        }
      }

      const insertChoice = db.prepare(
        `INSERT OR IGNORE INTO meal_choices (id, mealId, dedupToken, createdAt) VALUES (?, ?, ?, ?)`
      );
      for (const c of remote.choices) {
        if (!currentMealIds.has(c.meal_id)) continue;
        insertChoice.run(
          c.id,
          c.meal_id,
          c.dedup_token || null,
          toIsoTimestamp(c.created_at)
        );
      }

      const upsertReport = db.prepare(`
        INSERT INTO meal_reports (
          id, referenceCode, mealId, category, description, optionalContact,
          status, adminNotes, resolvedByAdminId, resolvedAt, submittedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          adminNotes = excluded.adminNotes,
          resolvedByAdminId = excluded.resolvedByAdminId,
          resolvedAt = excluded.resolvedAt
      `);
      const localReportMap = new Map(
        db
          .prepare(`SELECT id, status, resolvedAt FROM meal_reports`)
          .all()
          .map((r) => [r.id, r])
      );
      for (const r of remote.reports) {
        if (!currentMealIds.has(r.meal_id)) continue;
        const resolvedAt = toNullableIsoTimestamp(r.resolved_at);
        const submittedAt = toIsoTimestamp(r.submitted_at);
        const localRep = localReportMap.get(r.id);
        if (
          preferRemote ||
          !localRep ||
          toEpochMs(resolvedAt) >= toEpochMs(localRep.resolvedAt)
        ) {
          upsertReport.run(
            r.id,
            r.reference_code,
            r.meal_id,
            r.category,
            r.description,
            r.optional_contact || null,
            r.status || 'PENDING',
            r.admin_notes || null,
            r.resolved_by_admin_id ? resolveLocalAdminId(r.resolved_by_admin_id) : null,
            resolvedAt,
            submittedAt
          );
        }
      }

      const insertAudit = db.prepare(`
        INSERT OR IGNORE INTO admin_audit_logs (
          id, adminId, adminEmail, action, entityType, entityId, changeDetails, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const l of remote.auditLogs) {
        const detailsStr =
          typeof l.change_details === 'string'
            ? l.change_details
            : JSON.stringify(l.change_details || {});
        insertAudit.run(
          l.id,
          resolveLocalAdminId(l.admin_id) || 'admin-user-edoy',
          l.admin_email || 'adminverifier@sorsu.com',
          l.action,
          l.entity_type,
          l.entity_id,
          detailsStr,
          toIsoTimestamp(l.created_at)
        );
      }
      if (preferRemote && remote.vendors.length > 0) {
        const remoteVendorIdSet = new Set(remote.vendors.map((v) => v.id));
        const localVendors = db.prepare(`SELECT id FROM vendors`).all();
        const deleteLocalVendor = db.prepare(`DELETE FROM vendors WHERE id = ?`);
        for (const v of localVendors) {
          if (!remoteVendorIdSet.has(v.id)) {
            deleteLocalVendor.run(v.id);
          }
        }
      }
    })();

    lastRemoteRefreshAt = Date.now();
    return {
      success: true,
      restoredMeals,
      remoteMealCount: remote.meals.length,
    };
  } catch (err) {
    console.warn('Supabase restore warning:', err?.message || err);
    return {
      success: false,
      restoredMeals: 0,
      remoteMealCount: 0,
      error: err?.message || String(err),
    };
  }
}

/**
 * Deletes an unchosen meal choice from Supabase so unchoose actions persist across restarts/instances
 */
export async function deleteMealChoiceFromSupabase(mealId, dedupToken) {
  if (!mealId || !dedupToken || (!supabaseAdmin && !supabasePgPool)) return;
  try {
    if (supabaseAdmin) {
      await supabaseAdmin
        .from('meal_choices')
        .delete()
        .eq('meal_id', mealId)
        .eq('dedup_token', dedupToken);
      return;
    }
    if (supabasePgPool) {
      await supabasePgPool.query(
        `DELETE FROM public.meal_choices WHERE meal_id = $1 AND dedup_token = $2`,
        [mealId, dedupToken]
      );
    }
  } catch (err) {
    console.warn('Supabase choice delete warning:', err?.message || err);
  }
}

function withTimeout(promise, ms, label) {
  const p = Promise.resolve(promise);
  // Prevent late rejection from becoming an unhandledRejection if timeout wins the race
  p.catch(() => {});
  return Promise.race([
    p,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Timed out: ${label}`)), ms)
    ),
  ]);
}

const PHOTO_BUCKET = 'meal-photos';
let photoBucketEnsured = false;

async function ensureSupabasePhotoBucket() {
  if (photoBucketEnsured || !supabaseAdmin) return photoBucketEnsured;
  try {
    const { data: buckets, error } = await withTimeout(
      supabaseAdmin.storage.listBuckets(),
      4000,
      'listing storage buckets'
    );
    if (!error && Array.isArray(buckets)) {
      const exists = buckets.some((b) => b.name === PHOTO_BUCKET || b.id === PHOTO_BUCKET);
      if (!exists) {
        const { error: createErr } = await withTimeout(
          supabaseAdmin.storage.createBucket(PHOTO_BUCKET, {
            public: true,
            fileSizeLimit: 6 * 1024 * 1024,
            allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
          }),
          4000,
          'creating meal-photos bucket'
        );
        if (createErr && !String(createErr.message || '').toLowerCase().includes('already exists')) {
          console.warn('Supabase storage createBucket warning:', createErr.message);
          return false;
        }
      }
      photoBucketEnsured = true;
      return true;
    }
  } catch (err) {
    console.warn('Supabase storage bucket check warning:', err?.message || err);
  }
  return false;
}

export async function ensureRemotePhotosTable() {
  if (photosTableEnsured || !supabasePgPool || supabaseAdmin) return false;
  try {
    await withTimeout(
      supabasePgPool.query(`
        CREATE TABLE IF NOT EXISTS public.meal_photos (
          filename TEXT PRIMARY KEY,
          mime_type TEXT NOT NULL,
          data_base64 TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
        )
      `),
      3000,
      'creating meal_photos table'
    );
    photosTableEnsured = true;
    return true;
  } catch (err) {
    console.warn('Ensure meal_photos table warning:', err?.message || err);
    return false;
  }
}

async function upsertPhotoToRemote(filename, mimeType, dataBase64, createdAt, rawBuffer = null) {
  if (!supabaseAdmin && !supabasePgPool) return false;

  if (supabaseAdmin) {
    for (let attempt = 0; attempt < 2; attempt++) {
      let saved = false;
      try {
        const bucketReady = await ensureSupabasePhotoBucket();
        if (bucketReady) {
          const buf = rawBuffer || Buffer.from(dataBase64, 'base64');
          const { error: uploadErr } = await withTimeout(
            supabaseAdmin.storage.from(PHOTO_BUCKET).upload(filename, buf, {
              contentType: mimeType || 'image/jpeg',
              upsert: true,
            }),
            10000,
            'uploading meal photo to Supabase Storage'
          );
          if (!uploadErr) {
            saved = true;
          } else {
            photoBucketEnsured = false;
            console.warn('Supabase storage upload warning:', uploadErr.message);
          }
        }
      } catch (err) {
        photoBucketEnsured = false;
        console.warn('Supabase storage upload warning:', err?.message || err);
      }

      try {
        const { error } = await withTimeout(
          supabaseAdmin.from('meal_photos').upsert(
            {
              filename,
              mime_type: mimeType,
              data_base64: dataBase64,
              created_at: createdAt,
            },
            { onConflict: 'filename' }
          ),
          6000,
          'saving meal photo via Supabase API'
        );
        if (!error) {
          saved = true;
        }
      } catch (_err) {
        // Optional mirror table if created in Supabase
      }

      if (saved) return true;
    }
    return false;
  }

  if (supabasePgPool) {
    try {
      await ensureRemotePhotosTable();
      await withTimeout(
        supabasePgPool.query(
          `INSERT INTO public.meal_photos (filename, mime_type, data_base64, created_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (filename) DO UPDATE SET
             mime_type = EXCLUDED.mime_type,
             data_base64 = EXCLUDED.data_base64`,
          [filename, mimeType, dataBase64, createdAt]
        ),
        8000,
        'saving meal photo to Postgres'
      );
      return true;
    } catch (err) {
      console.warn('Save remote meal photo Postgres warning:', err?.message || err);
    }
  }

  return false;
}

/**
 * Ensures a meal's /assets/uploads/... photo is persisted remotely in Supabase
 */
export async function ensurePhotoSyncedToRemote(imageUrl) {
  if (typeof imageUrl !== 'string' || !imageUrl.startsWith('/assets/uploads/')) return true;
  const filename = path.basename(imageUrl.trim());
  if (!VALID_PHOTO_FILENAME.test(filename)) return true;
  if (!supabaseAdmin && !supabasePgPool) return true;

  const localRow = db
    .prepare(`SELECT mimeType, dataBase64, createdAt FROM meal_photos WHERE filename = ?`)
    .get(filename);
  if (localRow?.dataBase64) {
    return upsertPhotoToRemote(
      filename,
      localRow.mimeType || EXT_TO_MIME[path.extname(filename).slice(1).toLowerCase()] || 'image/jpeg',
      localRow.dataBase64,
      localRow.createdAt || new Date().toISOString()
    );
  }

  const diskPath = path.join(UPLOADS_DIR, filename);
  if (fs.existsSync(diskPath)) {
    const ext = path.extname(filename).slice(1).toLowerCase();
    const buf = await fs.promises.readFile(diskPath);
    return saveMealPhotoToStores(filename, EXT_TO_MIME[ext] || 'image/jpeg', buf);
  }
  return false;
}

/**
 * Persists an uploaded meal photo into local SQLite and Supabase so uploaded
 * meal images survive container restarts and work across both Render and AI Studio.
 */
export async function saveMealPhotoToStores(filename, mimeType, buffer) {
  if (!VALID_PHOTO_FILENAME.test(filename) || !Buffer.isBuffer(buffer)) return false;
  const dataBase64 = buffer.toString('base64');
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT OR REPLACE INTO meal_photos (filename, mimeType, dataBase64, createdAt)
     VALUES (?, ?, ?, ?)`
  ).run(filename, mimeType, dataBase64, createdAt);

  return upsertPhotoToRemote(filename, mimeType, dataBase64, createdAt, buffer);
}

/**
 * Retrieves an uploaded meal photo from disk cache, local SQLite, or Supabase,
 * and caches it locally on disk for subsequent requests.
 */
export async function getMealPhotoBuffer(filename) {
  if (!filename || !VALID_PHOTO_FILENAME.test(filename)) return null;
  const ext = path.extname(filename).slice(1).toLowerCase();
  const fallbackMime = EXT_TO_MIME[ext] || 'image/jpeg';

  // 1. Check local SQLite meal_photos
  const localRow = db
    .prepare(`SELECT mimeType, dataBase64 FROM meal_photos WHERE filename = ?`)
    .get(filename);
  if (localRow?.dataBase64) {
    const buf = Buffer.from(localRow.dataBase64, 'base64');
    try {
      await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
      await fs.promises.writeFile(path.join(UPLOADS_DIR, filename), buf, { mode: 0o644 });
    } catch (_e) {
      // Non-fatal cache write
    }
    return { buffer: buf, mimeType: localRow.mimeType || fallbackMime };
  }

  // 2. Fetch from Supabase (Storage bucket first, then meal_photos table; PG pool only if !supabaseAdmin)
  if (!supabaseAdmin && !supabasePgPool) return null;
  let resolvedBuf = null;
  let resolvedMime = fallbackMime;

  if (supabaseAdmin) {
    try {
      const { data: blobData, error: dlError } = await withTimeout(
        supabaseAdmin.storage.from(PHOTO_BUCKET).download(filename),
        5000,
        'downloading meal photo from Supabase Storage'
      );
      if (!dlError && blobData) {
        const arrBuf = await blobData.arrayBuffer();
        if (arrBuf && arrBuf.byteLength > 0) {
          resolvedBuf = Buffer.from(arrBuf);
          resolvedMime = blobData.type || fallbackMime;
        }
      }
    } catch (_err) {
      // Fall through to meal_photos table lookup
    }

    if (!resolvedBuf) {
      try {
        const { data, error } = await withTimeout(
          supabaseAdmin
            .from('meal_photos')
            .select('mime_type, data_base64')
            .eq('filename', filename)
            .limit(1)
            .maybeSingle(),
          4000,
          'fetching remote meal photo via API'
        );
        if (!error && data?.data_base64) {
          resolvedBuf = Buffer.from(data.data_base64, 'base64');
          resolvedMime = data.mime_type || fallbackMime;
        }
      } catch (_err) {
        // Ignore if table not present
      }
    }
  } else if (supabasePgPool) {
    try {
      const result = await withTimeout(
        supabasePgPool.query(
          `SELECT mime_type, data_base64 FROM public.meal_photos WHERE filename = $1 LIMIT 1`,
          [filename]
        ),
        3500,
        'fetching remote meal photo via Postgres'
      );
      const remotePhoto = result.rows?.[0] || null;
      if (remotePhoto?.data_base64) {
        resolvedBuf = Buffer.from(remotePhoto.data_base64, 'base64');
        resolvedMime = remotePhoto.mime_type || fallbackMime;
      }
    } catch (err) {
      console.warn('Fetch remote meal photo Postgres warning:', err?.message || err);
    }
  }

  if (resolvedBuf) {
    db.prepare(
      `INSERT OR REPLACE INTO meal_photos (filename, mimeType, dataBase64, createdAt)
       VALUES (?, ?, ?, ?)`
    ).run(filename, resolvedMime, resolvedBuf.toString('base64'), new Date().toISOString());
    try {
      await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
      await fs.promises.writeFile(path.join(UPLOADS_DIR, filename), resolvedBuf, { mode: 0o644 });
    } catch (_e) {
      // Non-fatal cache write
    }
    return { buffer: resolvedBuf, mimeType: resolvedMime };
  }

  return null;
}

/**
 * Ensures any pre-existing files in .data/uploads/ and local SQLite meal_photos are backed up to Supabase
 */
export async function backfillLocalUploadFilesToPhotoStores() {
  try {
    if (fs.existsSync(UPLOADS_DIR)) {
      const files = await fs.promises.readdir(UPLOADS_DIR);
      for (const file of files) {
        if (!VALID_PHOTO_FILENAME.test(file)) continue;
        const existing = db
          .prepare(`SELECT filename FROM meal_photos WHERE filename = ?`)
          .get(file);
        if (existing) continue;
        const ext = path.extname(file).slice(1).toLowerCase();
        const mimeType = EXT_TO_MIME[ext] || 'image/jpeg';
        const buf = await fs.promises.readFile(path.join(UPLOADS_DIR, file));
        await saveMealPhotoToStores(file, mimeType, buf);
      }
    }

    if (supabaseAdmin) {
      const bucketReady = await ensureSupabasePhotoBucket();
      if (bucketReady) {
        const { data: storedFiles, error } = await withTimeout(
          supabaseAdmin.storage.from(PHOTO_BUCKET).list('', { limit: 1000 }),
          4000,
          'listing Supabase Storage meal photos'
        );
        if (!error && Array.isArray(storedFiles)) {
          const remoteSet = new Set(storedFiles.map((f) => f.name));
          const localRows = db
            .prepare(`SELECT filename, mimeType, dataBase64, createdAt FROM meal_photos`)
            .all();
          for (const row of localRows) {
            if (!remoteSet.has(row.filename) && row.dataBase64) {
              await upsertPhotoToRemote(
                row.filename,
                row.mimeType || 'image/jpeg',
                row.dataBase64,
                row.createdAt || new Date().toISOString()
              );
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('Backfill upload photos warning:', err?.message || err);
  }
}

/**
 * Pulls latest changes from Supabase when cached local state is older than `maxAgeMs`
 * so edits/verifications/deletions made on another host (Render <-> AI Studio) appear automatically.
 */
export async function ensureFreshFromSupabaseIfStale(maxAgeMs = 1500, timeoutMs = 4000) {
  if (!supabaseAdmin && !supabasePgPool) return;
  if (syncInFlight) {
    try {
      await Promise.race([
        syncInFlight,
        new Promise((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
    } catch (_e) {
      // Ignore
    }
    return;
  }

  if (Date.now() - lastRemoteRefreshAt <= maxAgeMs) {
    return;
  }

  if (!refreshInFlight) {
    refreshInFlight = restoreFromSupabaseToLocal({ preferRemote: true }).finally(() => {
      refreshInFlight = null;
    });
  }

  try {
    await Promise.race([
      refreshInFlight,
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch (_e) {
    // Serve local SQLite gracefully if refresh times out
  }
}

/**
 * Triggers a non-blocking background sync to Supabase after local writes
 */
export function triggerBackgroundSupabaseSync() {
  syncLocalToSupabase().catch((err) => {
    console.warn('Background Supabase sync warning:', err?.message || err);
  });
}

/**
 * Awaits Supabase synchronization for up to `timeoutMs` so critical admin
 * mutations are persisted remotely before responding, without blocking forever
 * if the network is slow.
 */
export async function syncLocalToSupabaseWithTimeout(timeoutMs = 5500) {
  try {
    await Promise.race([
      syncLocalToSupabase(),
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch (err) {
    console.warn('Supabase sync warning:', err?.message || err);
  }
}
