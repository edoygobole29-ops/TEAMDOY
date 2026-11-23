import { supabaseAdmin, supabaseConfig } from './supabase.js';
import { db } from './database.js';

function assertNoError(result, context) {
  if (result?.error) {
    throw new Error(`${context}: ${result.error.message}`);
  }
  return result;
}

/**
 * Checks if Supabase has tables created and accessible
 */
export async function checkSupabaseStatus() {
  if (!supabaseConfig.isConfigured || !supabaseAdmin) {
    return {
      connected: false,
      hasTables: false,
      message: 'Supabase client is not configured.',
    };
  }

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

let syncInFlight = null;

/**
 * Full bidirectional-safe mirror from local SQLite database to Supabase:
 * - Upserts admins, vendors, dietary restrictions, allergens, ingredients, meals, junctions, reports, choices, and audit logs
 * - Reassigns meals to current vendors before pruning stale legacy vendors (e.g. ven-4, ven-5)
 * - Removes stale meals/vendors/junctions in Supabase that were deleted locally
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
      // 1. Sync Admins (resolve by lowercase email to avoid unique email conflicts)
      const localAdmins = db.prepare(`SELECT * FROM admins`).all();
      const existingSupaAdminsRes = assertNoError(
        await supabaseAdmin.from('admins').select('id, email'),
        'Fetch Supabase admins'
      );
      const supaAdminByEmail = new Map(
        (existingSupaAdminsRes.data || []).map((a) => [String(a.email).toLowerCase(), a.id])
      );
      const localToSupaAdminId = new Map();
      const adminsToUpsert = [];

      for (const a of localAdmins) {
        const emailKey = String(a.email).toLowerCase();
        const resolvedId = supaAdminByEmail.get(emailKey) || a.id;
        localToSupaAdminId.set(a.id, resolvedId);
        adminsToUpsert.push({
          id: resolvedId,
          google_subject_id: a.googleSubjectId || null,
          email: a.email,
          display_name: a.displayName,
          password_hash: a.passwordHash || null,
          role: a.role || 'verifier',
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

      // 2. Sync Vendors (Upsert current campus stalls first so meals can reference them)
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

      // 3. Sync Dietary Restrictions (resolve by lowercase name)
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

      // 4. Sync Allergens (resolve by lowercase name)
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

      // 5. Sync Ingredients (resolve by lowercase name to avoid unique name collisions)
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

      // 6. Sync Meals (updates vendor_id links BEFORE stale vendors are pruned)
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

      // 7. Prune stale meals & stale vendors (e.g. ven-4, ven-5) removed from the updated system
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

      // 8. Sync Meal Junction Tables (replace cleanly for current meals)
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

      // 9. Sync Meal Reports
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

      // 10. Sync Meal Choices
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

      // 11. Sync Admin Audit Logs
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
