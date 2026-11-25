import { supabaseAdmin, supabasePgPool, supabaseConfig } from './supabase.js';
import { db } from './database.js';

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

let syncInFlight = null;

async function syncViaPgPool() {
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

    // 5. Prune stale meals & stale vendors
    if (localMealIds.length > 0) {
      await client.query(`DELETE FROM public.meals WHERE NOT (id = ANY($1::text[]))`, [localMealIds]);
    }
    if (localVendorIds.length > 0) {
      await client.query(`DELETE FROM public.vendors WHERE NOT (id = ANY($1::text[]))`, [localVendorIds]);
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
export async function syncLocalToSupabase() {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    const status = await checkSupabaseStatus();
    if (!status.connected || !status.hasTables) {
      return {
        success: false,
        message: status.message,
      };
    }

    try {
      if (!supabaseAdmin && supabasePgPool) {
        return await syncViaPgPool();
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

      // 7. Prune stale meals & stale vendors
      const existingSupaMealsRes = assertNoError(
        await supabaseAdmin.from('meals').select('id'),
        'Fetch Supabase meal IDs'
      );
      const staleMealIds = (existingSupaMealsRes.data || [])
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
      const staleVendorIds = (existingSupaVendorsRes.data || [])
        .map((v) => v.id)
        .filter((id) => !localVendorIds.has(id));
      if (staleVendorIds.length > 0) {
        assertNoError(
          await supabaseAdmin.from('vendors').delete().in('id', staleVendorIds),
          'Delete stale vendors'
        );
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
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

/**
 * Triggers a non-blocking background sync to Supabase after local writes
 */
export function triggerBackgroundSupabaseSync() {
  syncLocalToSupabase().catch((err) => {
    console.warn('Background Supabase sync warning:', err?.message || err);
  });
}
