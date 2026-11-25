-- ==============================================================================
-- CAMPUS MEAL GUIDE — ALL-IN-ONE SUPABASE SQL SCRIPT
-- 1. Creates Enums & Tables (safe if run multiple times)
-- 2. Configures Row Level Security (RLS)
-- 3. Inserts Sample Seed Data (ON CONFLICT DO NOTHING)
-- 4. Runs the Public Verified Meals Query
-- Paste this entire script into the Supabase SQL Editor and click "Run".
-- ==============================================================================

-- 1. Create Enums
DO $$ BEGIN
    CREATE TYPE meal_status AS ENUM ('DRAFT', 'VERIFIED', 'FLAGGED', 'ARCHIVED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE report_status AS ENUM ('PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Create Tables
CREATE TABLE IF NOT EXISTS public.admins (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    google_subject_id TEXT UNIQUE,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'verifier',
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.vendors (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    description TEXT,
    contact_phone TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.meals (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    vendor_id TEXT NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    image_url TEXT,
    status meal_status NOT NULL DEFAULT 'DRAFT',
    verification_notes TEXT,
    verified_by_admin_id TEXT REFERENCES public.admins(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    safety_notes TEXT,
    is_sample_seed SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    archived_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_meals_status ON public.meals(status);
CREATE INDEX IF NOT EXISTS idx_meals_vendor_id ON public.meals(vendor_id);
CREATE INDEX IF NOT EXISTS idx_meals_price ON public.meals(price);

CREATE TABLE IF NOT EXISTS public.ingredients (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.meal_ingredients (
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    ingredient_id TEXT NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
    is_key_ingredient SMALLINT DEFAULT 0,
    PRIMARY KEY (meal_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS public.allergens (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS public.meal_allergens (
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    allergen_id TEXT NOT NULL REFERENCES public.allergens(id) ON DELETE CASCADE,
    severity TEXT DEFAULT 'CONTAINS',
    PRIMARY KEY (meal_id, allergen_id)
);

CREATE TABLE IF NOT EXISTS public.dietary_restrictions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    name TEXT UNIQUE NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS public.meal_dietary_restrictions (
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    dietary_id TEXT NOT NULL REFERENCES public.dietary_restrictions(id) ON DELETE CASCADE,
    verified_by_admin_id TEXT REFERENCES public.admins(id) ON DELETE SET NULL,
    review_notes TEXT,
    is_verified SMALLINT NOT NULL DEFAULT 1,
    PRIMARY KEY (meal_id, dietary_id)
);

CREATE TABLE IF NOT EXISTS public.meal_reports (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    reference_code TEXT UNIQUE NOT NULL,
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    optional_contact TEXT,
    status report_status NOT NULL DEFAULT 'PENDING',
    admin_notes TEXT,
    resolved_by_admin_id TEXT REFERENCES public.admins(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_status ON public.meal_reports(status);

CREATE TABLE IF NOT EXISTS public.meal_choices (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    meal_id TEXT NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
    dedup_token TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_meal_choices_meal_id ON public.meal_choices(meal_id);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    admin_id TEXT NOT NULL,
    admin_email TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    change_details JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 3. Row Level Security (RLS)
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_choices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dietary_restrictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allergens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_allergens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_dietary_restrictions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view verified meals only" ON public.meals;
CREATE POLICY "Public can view verified meals only" ON public.meals FOR SELECT USING (status = 'VERIFIED');

DROP POLICY IF EXISTS "Public can view vendors" ON public.vendors;
CREATE POLICY "Public can view vendors" ON public.vendors FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view dietary restrictions" ON public.dietary_restrictions;
CREATE POLICY "Public can view dietary restrictions" ON public.dietary_restrictions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view allergens" ON public.allergens;
CREATE POLICY "Public can view allergens" ON public.allergens FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view ingredients" ON public.ingredients;
CREATE POLICY "Public can view ingredients" ON public.ingredients FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view meal ingredients" ON public.meal_ingredients;
CREATE POLICY "Public can view meal ingredients" ON public.meal_ingredients FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view meal allergens" ON public.meal_allergens;
CREATE POLICY "Public can view meal allergens" ON public.meal_allergens FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view meal dietary" ON public.meal_dietary_restrictions;
CREATE POLICY "Public can view meal dietary" ON public.meal_dietary_restrictions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can view meal choices" ON public.meal_choices;
CREATE POLICY "Public can view meal choices" ON public.meal_choices FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can submit meal reports" ON public.meal_reports;
CREATE POLICY "Public can submit meal reports" ON public.meal_reports FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public can record meal choices" ON public.meal_choices;
CREATE POLICY "Public can record meal choices" ON public.meal_choices FOR INSERT WITH CHECK (true);

-- 4. Seed Initial Data & Clean Up Legacy Admin Accounts
INSERT INTO public.admins (id, email, display_name, password_hash, role) VALUES
('admin-user-edoy', 'adminverifier@sorsu.com', 'Authorized Verifier', NULL, 'admin')
ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    display_name = EXCLUDED.display_name,
    password_hash = NULL,
    role = EXCLUDED.role,
    updated_at = NOW();

UPDATE public.meals SET verified_by_admin_id = 'admin-user-edoy'
WHERE verified_by_admin_id IN ('admin-sorsu-main', 'admin-sorsu-verifier');

UPDATE public.meal_dietary_restrictions SET verified_by_admin_id = 'admin-user-edoy'
WHERE verified_by_admin_id IN ('admin-sorsu-main', 'admin-sorsu-verifier');

UPDATE public.meal_reports SET resolved_by_admin_id = 'admin-user-edoy'
WHERE resolved_by_admin_id IN ('admin-sorsu-main', 'admin-sorsu-verifier');

UPDATE public.admin_audit_logs SET admin_id = 'admin-user-edoy'
WHERE admin_id IN ('admin-sorsu-main', 'admin-sorsu-verifier');

DELETE FROM public.admins
WHERE id IN ('admin-sorsu-main', 'admin-sorsu-verifier');

INSERT INTO public.vendors (id, name, location, description, contact_phone) VALUES
('ven-1', 'Biglang Liko', 'SSU Bulan Campus, Biglang Liko Area', 'Local campus food stall serving affordable home-cooked rice meals, lugaw, and student snacks.', '0917-123-4567'),
('ven-2', 'School Canteen', 'SSU Bulan Main School Canteen', 'Main campus canteen offering everyday Filipino viands, vegetable dishes, and noodle bowls.', '0928-555-8899'),
('ven-3', 'Java Rice', 'SSU Bulan Campus, Java Rice Stall', 'Campus food stall specializing in spiced rice bowls, grilled halal chicken, and beef kebab plates.', '0905-333-2211')
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    location = EXCLUDED.location,
    description = EXCLUDED.description,
    contact_phone = EXCLUDED.contact_phone;

INSERT INTO public.dietary_restrictions (id, name, description) VALUES
('diet-vegan', 'Vegan', 'Contains zero animal products, meat, dairy, eggs, or animal byproducts.'),
('diet-vegetarian', 'Vegetarian', 'Meat-free dishes that may include dairy or eggs.'),
('diet-gluten-free', 'Gluten-Free', 'Formulated without wheat, barley, rye, or common soy sauce containing wheat.'),
('diet-lactose-free', 'Lactose-Free', 'Free of milk, cheese, butter, and mammalian dairy products.'),
('diet-halal', 'Halal', 'Prepared in accordance with Islamic dietary laws, strictly no pork or alcohol cross-contamination.'),
('diet-nut-free', 'Nut-Free', 'Free from peanuts, tree nuts, and peanut oils.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.allergens (id, name, description) VALUES
('alg-peanuts', 'Peanuts', 'Peanut ingredients or peanut cooking oils'),
('alg-tree-nuts', 'Tree Nuts', 'Cashews, pili nuts, almonds, walnuts'),
('alg-dairy', 'Dairy / Milk', 'Cow milk, butter, condensed milk, cheese'),
('alg-eggs', 'Eggs', 'Chicken or duck egg products'),
('alg-wheat', 'Wheat / Gluten', 'Wheat flour, traditional soy sauce, noodles'),
('alg-soy', 'Soy', 'Soybeans, tofu, tokwa, soy sauce'),
('alg-fish', 'Fish', 'Fresh fish, patis (fish sauce), bagoong isda'),
('alg-shellfish', 'Shellfish', 'Shrimp, crab, alamang (shrimp paste)')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.meals (
    id, vendor_id, name, description, price, image_url, status,
    verification_notes, verified_by_admin_id, verified_at, safety_notes, is_sample_seed
) VALUES
('meal-1', 'ven-2', 'Ginisang Monggo with Malunggay (Pork-Free)', 'Mung bean stew simmered with fresh homegrown moringa leaves, ripe native tomatoes, garlic, and onions. Cooked in vegetable oil with no meat or fish broth.', 35.00, '/assets/aistudio/Ginisang_Monggo_with_Malunggay__Pork-Free__ad6fe8c0.jpg', 'VERIFIED', 'Vendor recipe reviewed in-person at School Canteen. Confirmed zero pork or pork broth used. Prepared in separate vegetable pot.', 'admin-user-edoy', '2026-10-15T09:30:00Z', 'Cooked on a dedicated vegetable stove. Soy sauce is not used; seasoned with iodized rock salt.', 1),
('meal-2', 'ven-1', 'Crispy Tokwa Bites with Calamansi-Glaze', 'Golden fried local soybean bean curd tossed in fresh Bulan calamansi juice, mild native chili, and gluten-free tamari reduction.', 40.00, '/assets/aistudio/Crispy_Tokwa_Bites_with_Calamansi-Glaze_6a6dbc15.jpg', 'VERIFIED', 'Biglang Liko stall inspected. Vendor uses dedicated non-GMO local tofu and single-use vegetable oil.', 'admin-user-edoy', '2026-10-18T14:15:00Z', 'Contains Soy. Fryer oil is reserved exclusively for tofu and vegetable lumpia.', 1),
('meal-3', 'ven-3', 'Halal Chicken Inasal Rice Bowl', 'Marinated chicken breast skewers grilled over charcoal with lemongrass, ginger, annatto oil, and calamansi. Served with steaming garlic rice.', 65.00, '/assets/aistudio/Halal_Chicken_Inasal_Rice_Bowl_b641a195.jpg', 'VERIFIED', 'Java Rice stall presented certified Halal poultry delivery invoices. Separate halal charcoal grill and separate utensils verified.', 'admin-user-edoy', '2026-10-20T11:00:00Z', 'Strict Halal protocol observed. No alcohol or pork stored within the stall.', 1),
('meal-4', 'ven-2', 'Laing na Dahon ng Gabi (Pure Coconut Milk & Chili)', 'Sun-dried taro leaves slowly simmered in thick coconut cream (kakang gata), ginger, garlic, and sili. Made strictly without pork or shrimp paste.', 45.00, '/assets/aistudio/Laing_na_Dahon_ng_Gabi__Pure_Coconut_Milk__d687dea6.jpg', 'VERIFIED', 'Checked ingredients batch at School Canteen. Vendor verified no bagoong (alamang) or dried fish used.', 'admin-user-edoy', '2026-10-22T08:45:00Z', 'Natural rich coconut milk. No crustacean products.', 1),
('meal-5', 'ven-1', 'Plain Steamed Lugaw with Toasted Garlic & Calamansi', 'Traditional comforting rice congee gently cooked with ginger and scallions. Served with fresh calamansi and golden toasted garlic.', 25.00, '/assets/aistudio/Plain_Steamed_Lugaw_with_Toasted_Garlic_1c8a1959.jpg', 'VERIFIED', 'Biglang Liko stall verified base is pure water, ginger, and local Dinorado rice with no chicken bouillon cubes or MSG.', 'admin-user-edoy', '2026-10-23T07:15:00Z', 'Extremely mild, easy to digest, zero dairy or gluten.', 1),
('meal-6', 'ven-2', 'Vegetable Bihon Guisado', 'Gluten-free rice vermicelli noodles wok-stirred with fresh cabbage, shredded carrots, chayote, and green beans in vegetable seasoning.', 35.00, '/assets/aistudio/Vegetable_Bihon_Guisado_ccc7febd.jpg', 'VERIFIED', 'Ingredients verified at School Canteen. Rice vermicelli noodles checked for 100% rice flour purity.', 'admin-user-edoy', '2026-10-24T10:00:00Z', 'Cooked on a clean wok with vegetable oil. Free of egg and dairy.', 1),
('meal-7', 'ven-3', 'Halal Spiced Beef Kebab with Turmeric Rice', 'Lean minced beef marinated in cumin, coriander, and native onions, char-grilled and served with golden turmeric jasmine rice.', 75.00, '/assets/aistudio/Halal_Beef_Kebab_Plate_aa4b1119.jpg', 'VERIFIED', 'Halal certificate checked for beef supplier at Java Rice. Turmeric rice prepared with real luyang dilaw (raw turmeric), not artificial dye.', 'admin-user-edoy', '2026-10-25T13:30:00Z', 'Zero peanut or tree nut traces. Egg-free formulation.', 1),
('meal-draft-1', 'ven-1', 'Tortang Talong with Tomato Salsa (Under Review)', 'Roasted eggplant coated with beaten eggs and pan-fried. Awaiting allergen inspection on seasoning oil.', 35.00, '', 'DRAFT', 'Pending vendor check on shared griddle cross-contact with shrimp paste.', NULL, NULL, 'Not yet verified. Do not consume if you have severe egg or fish allergies.', 1),
('meal-flagged-1', 'ven-2', 'Arroz Caldo with Toasted Garlic (FLAGGED FOR REVIEW)', 'Warm chicken and ginger rice broth. Flagged after student report indicated presence of non-declared chicken liver garnish.', 30.00, '/assets/aistudio/Plain_Steamed_Lugaw_with_Toasted_Garlic_1c8a1959.jpg', 'FLAGGED', 'Flagged on 2026-10-26 due to student report RPT-2026-0012 regarding unlisted organ meats.', 'admin-user-edoy', '2026-10-10T12:00:00Z', 'Listing temporarily withdrawn from public directory while vendor confirms recipe.', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.meal_dietary_restrictions (meal_id, dietary_id, verified_by_admin_id, review_notes, is_verified) VALUES
('meal-1', 'diet-vegan', 'admin-user-edoy', 'Verified plant-based', 1),
('meal-1', 'diet-vegetarian', 'admin-user-edoy', 'Verified meat-free', 1),
('meal-1', 'diet-gluten-free', 'admin-user-edoy', 'No wheat/soy sauce', 1),
('meal-2', 'diet-vegan', 'admin-user-edoy', 'Verified plant-based', 1),
('meal-3', 'diet-halal', 'admin-user-edoy', 'Halal poultry verified', 1),
('meal-4', 'diet-vegan', 'admin-user-edoy', 'Pure gata base', 1),
('meal-5', 'diet-vegan', 'admin-user-edoy', 'Pure rice & ginger', 1)
ON CONFLICT (meal_id, dietary_id) DO NOTHING;

-- 5. Verify by Querying Filtered VERIFIED Meals (Vegan, <= 50 PHP)
SELECT
    m.id,
    m.name,
    m.description,
    m.price,
    m.status,
    v.name AS vendor_name,
    v.location AS vendor_location,
    (SELECT COUNT(*) FROM public.meal_choices mc WHERE mc.meal_id = m.id) AS choice_count
FROM public.meals m
JOIN public.vendors v ON m.vendor_id = v.id
WHERE m.status = 'VERIFIED'
  AND m.price <= 50.00
  AND EXISTS (
      SELECT 1
      FROM public.meal_dietary_restrictions mdr
      JOIN public.dietary_restrictions dr ON mdr.dietary_id = dr.id
      WHERE mdr.meal_id = m.id
        AND mdr.is_verified = 1
        AND LOWER(dr.name) = 'vegan'
  )
ORDER BY choice_count DESC, m.created_at DESC
LIMIT 9 OFFSET 0;
