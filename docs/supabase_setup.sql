-- ==============================================================================
-- SUPABASE POSTGRESQL HOSTING SETUP & ROW LEVEL SECURITY (RLS) POLICIES
-- Campus Meal Guide — Sorsogon State University Bulan Campus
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

CREATE TABLE IF NOT EXISTS public.meal_photos (
    filename TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    data_base64 TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================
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
ALTER TABLE public.meal_photos ENABLE ROW LEVEL SECURITY;

-- 1. Public can only read VERIFIED meals
DROP POLICY IF EXISTS "Public can view verified meals only" ON public.meals;
CREATE POLICY "Public can view verified meals only" 
ON public.meals FOR SELECT 
USING (status = 'VERIFIED');

-- 2. Public can view vendors, dietary restrictions, allergens, ingredients, and choice counts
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

-- 3. Public can submit reports
DROP POLICY IF EXISTS "Public can submit meal reports" ON public.meal_reports;
CREATE POLICY "Public can submit meal reports" 
ON public.meal_reports FOR INSERT 
WITH CHECK (true);

-- 4. Public can record meal choices
DROP POLICY IF EXISTS "Public can record meal choices" ON public.meal_choices;
CREATE POLICY "Public can record meal choices" 
ON public.meal_choices FOR INSERT 
WITH CHECK (true);

-- 5. Service role / Authorized Owner full access
DROP POLICY IF EXISTS "Admins have full access to meals" ON public.meals;
CREATE POLICY "Admins have full access to meals" 
ON public.meals FOR ALL 
USING (LOWER(auth.jwt() ->> 'email') = 'adminverifier@sorsu.com')
WITH CHECK (LOWER(auth.jwt() ->> 'email') = 'adminverifier@sorsu.com');
