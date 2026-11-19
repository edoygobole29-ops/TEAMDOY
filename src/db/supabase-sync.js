import { supabase, supabaseAdmin, supabaseConfig } from './supabase.js';
import { db } from './database.js';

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
    const { data, error } = await supabaseAdmin.from('meals').select('id').limit(1);
    if (error) {
      if (error.code === 'PGRST205' || error.message?.includes('schema cache') || error.message?.includes('relation') || error.code === '42P01') {
        return {
          connected: true,
          hasTables: false,
          error: error.message,
          message: 'Connected to Supabase project, but database tables are not yet created. Run docs/supabase_setup.sql in the Supabase SQL Editor.',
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

/**
 * Syncs local database records to Supabase once tables are provisioned
 */
export async function syncLocalToSupabase() {
  const status = await checkSupabaseStatus();
  if (!status.connected || !status.hasTables) {
    return {
      success: false,
      message: status.message,
    };
  }

  try {
    // 1. Sync Vendors
    const localVendors = db.prepare(`SELECT * FROM vendors`).all();
    if (localVendors.length > 0) {
      const vendorRows = localVendors.map(v => ({
        id: v.id,
        name: v.name,
        location: v.location,
        description: v.description,
        contact_phone: v.contactPhone,
        created_at: v.createdAt,
        updated_at: v.updatedAt,
      }));
      await supabaseAdmin.from('vendors').upsert(vendorRows, { onConflict: 'id' });
    }

    // 2. Sync Dietary Restrictions
    const localDietary = db.prepare(`SELECT * FROM dietary_restrictions`).all();
    if (localDietary.length > 0) {
      await supabaseAdmin.from('dietary_restrictions').upsert(localDietary, { onConflict: 'id' });
    }

    // 3. Sync Allergens
    const localAllergens = db.prepare(`SELECT * FROM allergens`).all();
    if (localAllergens.length > 0) {
      await supabaseAdmin.from('allergens').upsert(localAllergens, { onConflict: 'id' });
    }

    // 4. Sync Ingredients
    const localIngredients = db.prepare(`SELECT * FROM ingredients`).all();
    if (localIngredients.length > 0) {
      await supabaseAdmin.from('ingredients').upsert(localIngredients, { onConflict: 'id' });
    }

    // 5. Sync Meals
    const localMeals = db.prepare(`SELECT * FROM meals`).all();
    if (localMeals.length > 0) {
      const mealRows = localMeals.map(m => ({
        id: m.id,
        vendor_id: m.vendorId,
        name: m.name,
        description: m.description,
        price: m.price,
        image_url: m.imageUrl,
        status: m.status,
        verification_notes: m.verificationNotes,
        verified_by_admin_id: m.verifiedByAdminId,
        verified_at: m.verifiedAt,
        safety_notes: m.safetyNotes,
        is_sample_seed: m.isSampleSeed,
        created_at: m.createdAt,
        updated_at: m.updatedAt,
        archived_at: m.archivedAt,
      }));
      await supabaseAdmin.from('meals').upsert(mealRows, { onConflict: 'id' });
    }

    // 6. Sync Junctions
    const localMealIngr = db.prepare(`SELECT * FROM meal_ingredients`).all();
    if (localMealIngr.length > 0) {
      const rows = localMealIngr.map(r => ({
        meal_id: r.mealId,
        ingredient_id: r.ingredientId,
        is_key_ingredient: r.isKeyIngredient,
      }));
      await supabaseAdmin.from('meal_ingredients').upsert(rows, { onConflict: 'meal_id,ingredient_id' });
    }

    const localMealAller = db.prepare(`SELECT * FROM meal_allergens`).all();
    if (localMealAller.length > 0) {
      const rows = localMealAller.map(r => ({
        meal_id: r.mealId,
        allergen_id: r.allergenId,
        severity: r.severity,
      }));
      await supabaseAdmin.from('meal_allergens').upsert(rows, { onConflict: 'meal_id,allergen_id' });
    }

    const localMealDiet = db.prepare(`SELECT * FROM meal_dietary_restrictions`).all();
    if (localMealDiet.length > 0) {
      const rows = localMealDiet.map(r => ({
        meal_id: r.mealId,
        dietary_id: r.dietaryId,
        verified_by_admin_id: r.verifiedByAdminId,
        review_notes: r.reviewNotes,
        is_verified: r.isVerified,
      }));
      await supabaseAdmin.from('meal_dietary_restrictions').upsert(rows, { onConflict: 'meal_id,dietary_id' });
    }

    return {
      success: true,
      message: `Successfully synchronized ${localMeals.length} meals, ${localVendors.length} vendors, and all dietary mappings to Supabase.`,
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
