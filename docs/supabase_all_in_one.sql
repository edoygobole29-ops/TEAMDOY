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

-- 4. Seed Initial Data
INSERT INTO public.admins (id, email, display_name, password_hash, role) VALUES
('admin-user-edoy', 'edoygobole29@gmail.com', 'Edoy (Authorized Verifier)', 'verifier2026', 'admin'),
('admin-sorsu-verifier', 'verifier.bulan@sorsu.edu.ph', 'SorsU CICT Food Committee Verifier', 'verifier2026', 'verifier'),
('admin-sorsu-main', 'admin@sorsu.edu.ph', 'SSU Bulan Campus Admin', 'verifier2026', 'admin')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vendors (id, name, location, description, contact_phone) VALUES
('ven-1', 'Aling Nena''s Lutong Bahay', 'Main University Canteen, Stall #1', 'Home-cooked traditional Bicolano vegetable and fish dishes for Bulan students.', '0917-123-4567'),
('ven-2', 'Bulan Fresh Bites & Greens', 'CICT Building Kiosk, Ground Floor', 'Healthy, plant-based and vegetable merienda choices prepared daily.', '0928-555-8899'),
('ven-3', 'Manong Jun''s Halal Grill & Carinderia', 'West Gate Food Alley, Stall #4', 'Certified halal-sourced beef, chicken, and vegetable viands without pork or lard.', '0905-333-2211'),
('ven-4', 'Kasanggayahan Health Bowls', 'Student Activity Center, South Wing', 'Nutritious rice bowls, corn dishes, and allergen-conscious student meals.', '0919-444-7733'),
('ven-5', 'Nanay Elena''s Merienda & Lugawan', 'Old Library Pavilion Kiosk', 'Budget-friendly warm rice porridge, boiled sweet potatoes, and saba bananas.', '0922-888-1122')
ON CONFLICT (id) DO NOTHING;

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
('meal-1', 'ven-1', 'Ginisang Monggo with Malunggay (Pork-Free)', 'Mung bean stew simmered with fresh homegrown moringa leaves, ripe native tomatoes, garlic, and onions. Cooked in vegetable oil with no meat or fish broth.', 35.00, 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80', 'VERIFIED', 'Vendor recipe reviewed in-person at Bulan Campus Canteen Stall 1. Confirmed zero pork or pork broth used.', 'admin-user-edoy', '2026-10-15T09:30:00Z', 'Cooked on a dedicated vegetable stove. Seasoned with iodized rock salt.', 1),
('meal-2', 'ven-2', 'Crispy Tokwa Bites with Calamansi-Glaze', 'Golden fried local soybean bean curd tossed in fresh Bulan calamansi juice, mild native chili, and gluten-free tamari reduction.', 40.00, 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80', 'VERIFIED', 'CICT Kiosk inspected. Vendor uses dedicated non-GMO local tofu and single-use vegetable oil.', 'admin-sorsu-verifier', '2026-10-18T14:15:00Z', 'Contains Soy. Fryer oil is reserved exclusively for tofu and vegetable lumpia.', 1),
('meal-3', 'ven-3', 'Halal Chicken Inasal Rice Bowl', 'Marinated chicken breast skewers grilled over charcoal with lemongrass, ginger, annatto oil, and calamansi. Served with steaming garlic rice.', 65.00, 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=800&q=80', 'VERIFIED', 'Manong Jun presented certified Halal poultry delivery invoices. Separate halal charcoal grill verified.', 'admin-user-edoy', '2026-10-20T11:00:00Z', 'Strict Halal protocol observed. No alcohol or pork stored within the stall.', 1),
('meal-4', 'ven-4', 'Laing na Dahon ng Gabi (Pure Coconut Milk & Chili)', 'Sun-dried taro leaves slowly simmered in thick coconut cream (kakang gata), ginger, garlic, and sili. Made strictly without pork or shrimp paste.', 45.00, 'https://images.unsplash.com/photo-1546549032-9571cd6b27df?auto=format&fit=crop&w=800&q=80', 'VERIFIED', 'Checked ingredients batch in Student Center South Wing. No bagoong or dried fish used.', 'admin-sorsu-verifier', '2026-10-22T08:45:00Z', 'Natural rich coconut milk. No crustacean products.', 1),
('meal-5', 'ven-5', 'Plain Steamed Lugaw with Toasted Garlic & Calamansi', 'Traditional comforting rice congee gently cooked with ginger and scallions. Served with fresh calamansi and golden toasted garlic.', 25.00, 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80', 'VERIFIED', 'Nanay Elena verified base is pure water, ginger, and Dinorado rice with no chicken bouillon cubes.', 'admin-user-edoy', '2026-10-23T07:15:00Z', 'Extremely mild, easy to digest, zero dairy or gluten.', 1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.meal_dietary_restrictions (meal_id, dietary_id, verified_by_admin_id, review_notes, is_verified) VALUES
('meal-1', 'diet-vegan', 'admin-user-edoy', 'Verified plant-based', 1),
('meal-1', 'diet-vegetarian', 'admin-user-edoy', 'Verified meat-free', 1),
('meal-1', 'diet-gluten-free', 'admin-user-edoy', 'No wheat/soy sauce', 1),
('meal-2', 'diet-vegan', 'admin-sorsu-verifier', 'Verified plant-based', 1),
('meal-3', 'diet-halal', 'admin-user-edoy', 'Halal poultry verified', 1),
('meal-4', 'diet-vegan', 'admin-sorsu-verifier', 'Pure gata base', 1),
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
