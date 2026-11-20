-- ==============================================================================
-- CAMPUS MEAL GUIDE — SUPABASE DATA QUERIES (SEED + CRUD + FILTERING)
-- Run docs/supabase_setup.sql first, then run these queries in Supabase SQL Editor.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SEED INITIAL DATA (Admins, Vendors, Dietary, Allergens, Meals)
-- ------------------------------------------------------------------------------

-- 1a. Authorized Verifiers / Admins
INSERT INTO public.admins (id, email, display_name, password_hash, role) VALUES
('admin-user-edoy', 'edoygobole29@gmail.com', 'Edoy (Authorized Verifier)', 'verifier2026', 'admin'),
('admin-sorsu-verifier', 'verifier.bulan@sorsu.edu.ph', 'SorsU CICT Food Committee Verifier', 'verifier2026', 'verifier'),
('admin-sorsu-main', 'admin@sorsu.edu.ph', 'SSU Bulan Campus Admin', 'verifier2026', 'admin')
ON CONFLICT (id) DO NOTHING;

-- 1b. Campus Food Vendors
INSERT INTO public.vendors (id, name, location, description, contact_phone) VALUES
('ven-1', 'Aling Nena''s Lutong Bahay', 'Main University Canteen, Stall #1', 'Home-cooked traditional Bicolano vegetable and fish dishes for Bulan students.', '0917-123-4567'),
('ven-2', 'Bulan Fresh Bites & Greens', 'CICT Building Kiosk, Ground Floor', 'Healthy, plant-based and vegetable merienda choices prepared daily.', '0928-555-8899'),
('ven-3', 'Manong Jun''s Halal Grill & Carinderia', 'West Gate Food Alley, Stall #4', 'Certified halal-sourced beef, chicken, and vegetable viands without pork or lard.', '0905-333-2211'),
('ven-4', 'Kasanggayahan Health Bowls', 'Student Activity Center, South Wing', 'Nutritious rice bowls, corn dishes, and allergen-conscious student meals.', '0919-444-7733'),
('ven-5', 'Nanay Elena''s Merienda & Lugawan', 'Old Library Pavilion Kiosk', 'Budget-friendly warm rice porridge, boiled sweet potatoes, and saba bananas.', '0922-888-1122')
ON CONFLICT (id) DO NOTHING;

-- 1c. Dietary Classifications
INSERT INTO public.dietary_restrictions (id, name, description) VALUES
('diet-vegan', 'Vegan', 'Contains zero animal products, meat, dairy, eggs, or animal byproducts.'),
('diet-vegetarian', 'Vegetarian', 'Meat-free dishes that may include dairy or eggs.'),
('diet-gluten-free', 'Gluten-Free', 'Formulated without wheat, barley, rye, or common soy sauce containing wheat.'),
('diet-lactose-free', 'Lactose-Free', 'Free of milk, cheese, butter, and mammalian dairy products.'),
('diet-halal', 'Halal', 'Prepared in accordance with Islamic dietary laws, strictly no pork or alcohol cross-contamination.'),
('diet-nut-free', 'Nut-Free', 'Free from peanuts, tree nuts, and peanut oils.')
ON CONFLICT (id) DO NOTHING;

-- 1d. Food Allergens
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

-- 1e. Sample Verified, Draft & Flagged Meals
INSERT INTO public.meals (
    id, vendor_id, name, description, price, image_url, status,
    verification_notes, verified_by_admin_id, verified_at, safety_notes, is_sample_seed
) VALUES
(
    'meal-1', 'ven-1',
    'Ginisang Monggo with Malunggay (Pork-Free)',
    'Mung bean stew simmered with fresh homegrown moringa leaves, ripe native tomatoes, garlic, and onions. Cooked in vegetable oil with no meat or fish broth.',
    35.00,
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
    'VERIFIED',
    'Vendor recipe reviewed in-person at Bulan Campus Canteen Stall 1. Confirmed zero pork or pork broth used.',
    'admin-user-edoy', '2026-10-15T09:30:00Z',
    'Cooked on a dedicated vegetable stove. Seasoned with iodized rock salt.', 1
),
(
    'meal-2', 'ven-2',
    'Crispy Tokwa Bites with Calamansi-Glaze',
    'Golden fried local soybean bean curd tossed in fresh Bulan calamansi juice, mild native chili, and gluten-free tamari reduction.',
    40.00,
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&q=80',
    'VERIFIED',
    'CICT Kiosk inspected. Vendor uses dedicated non-GMO local tofu and single-use vegetable oil.',
    'admin-sorsu-verifier', '2026-10-18T14:15:00Z',
    'Contains Soy. Fryer oil is reserved exclusively for tofu and vegetable lumpia.', 1
),
(
    'meal-3', 'ven-3',
    'Halal Chicken Inasal Rice Bowl',
    'Marinated chicken breast skewers grilled over charcoal with lemongrass, ginger, annatto oil, and calamansi. Served with steaming garlic rice.',
    65.00,
    'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=800&q=80',
    'VERIFIED',
    'Manong Jun presented certified Halal poultry delivery invoices. Separate halal charcoal grill verified.',
    'admin-user-edoy', '2026-10-20T11:00:00Z',
    'Strict Halal protocol observed. No alcohol or pork stored within the stall.', 1
),
(
    'meal-4', 'ven-4',
    'Laing na Dahon ng Gabi (Pure Coconut Milk & Chili)',
    'Sun-dried taro leaves slowly simmered in thick coconut cream (kakang gata), ginger, garlic, and sili. Made strictly without pork or shrimp paste.',
    45.00,
    'https://images.unsplash.com/photo-1546549032-9571cd6b27df?auto=format&fit=crop&w=800&q=80',
    'VERIFIED',
    'Checked ingredients batch in Student Center South Wing. No bagoong or dried fish used.',
    'admin-sorsu-verifier', '2026-10-22T08:45:00Z',
    'Natural rich coconut milk. No crustacean products.', 1
),
(
    'meal-5', 'ven-5',
    'Plain Steamed Lugaw with Toasted Garlic & Calamansi',
    'Traditional comforting rice congee gently cooked with ginger and scallions. Served with fresh calamansi and golden toasted garlic.',
    25.00,
    'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80',
    'VERIFIED',
    'Nanay Elena verified base is pure water, ginger, and Dinorado rice with no chicken bouillon cubes.',
    'admin-user-edoy', '2026-10-23T07:15:00Z',
    'Extremely mild, easy to digest, zero dairy or gluten.', 1
)
ON CONFLICT (id) DO NOTHING;

-- 1f. Link Meal Dietary Tags & Allergens
INSERT INTO public.meal_dietary_restrictions (meal_id, dietary_id, verified_by_admin_id, review_notes, is_verified) VALUES
('meal-1', 'diet-vegan', 'admin-user-edoy', 'Verified plant-based', 1),
('meal-1', 'diet-vegetarian', 'admin-user-edoy', 'Verified meat-free', 1),
('meal-1', 'diet-gluten-free', 'admin-user-edoy', 'No wheat/soy sauce', 1),
('meal-1', 'diet-lactose-free', 'admin-user-edoy', 'No dairy', 1),
('meal-1', 'diet-nut-free', 'admin-user-edoy', 'No nuts', 1),
('meal-2', 'diet-vegan', 'admin-sorsu-verifier', 'Verified plant-based', 1),
('meal-2', 'diet-gluten-free', 'admin-sorsu-verifier', 'Uses tamari', 1),
('meal-3', 'diet-halal', 'admin-user-edoy', 'Halal poultry verified', 1),
('meal-3', 'diet-gluten-free', 'admin-user-edoy', 'No wheat marinade', 1),
('meal-4', 'diet-vegan', 'admin-sorsu-verifier', 'Pure gata base', 1),
('meal-4', 'diet-halal', 'admin-sorsu-verifier', 'No pork/alcohol', 1),
('meal-5', 'diet-vegan', 'admin-user-edoy', 'Pure rice & ginger', 1),
('meal-5', 'diet-halal', 'admin-user-edoy', 'Halal compliant', 1)
ON CONFLICT (meal_id, dietary_id) DO NOTHING;

INSERT INTO public.meal_allergens (meal_id, allergen_id, severity) VALUES
('meal-2', 'alg-soy', 'CONTAINS')
ON CONFLICT (meal_id, allergen_id) DO NOTHING;


-- ------------------------------------------------------------------------------
-- 2. DATA QUERIES (MENU, FILTERING, ANALYTICS, REPORTING, ADMIN)
-- ------------------------------------------------------------------------------

-- 2a. Public Directory Query: All VERIFIED meals with Vendor, Dietary Badges, Allergens & Choice Count
SELECT
    m.id,
    m.name,
    m.description,
    m.price,
    m.image_url,
    m.verified_at,
    v.name AS vendor_name,
    v.location AS vendor_location,
    COALESCE(
        ARRAY_AGG(DISTINCT dr.name) FILTER (WHERE dr.name IS NOT NULL),
        '{}'
    ) AS dietary_badges,
    COALESCE(
        ARRAY_AGG(DISTINCT al.name) FILTER (WHERE al.name IS NOT NULL),
        '{}'
    ) AS declared_allergens,
    COUNT(DISTINCT mc.id) AS choice_count
FROM public.meals m
JOIN public.vendors v ON m.vendor_id = v.id
LEFT JOIN public.meal_dietary_restrictions mdr ON m.id = mdr.meal_id AND mdr.is_verified = 1
LEFT JOIN public.dietary_restrictions dr ON mdr.dietary_id = dr.id
LEFT JOIN public.meal_allergens ma ON m.id = ma.meal_id
LEFT JOIN public.allergens al ON ma.allergen_id = al.id
LEFT JOIN public.meal_choices mc ON m.id = mc.meal_id
WHERE m.status = 'VERIFIED'
GROUP BY m.id, v.id
ORDER BY choice_count DESC, m.verified_at DESC;

-- 2b. Student Filter Query: Search keyword, Max Budget (e.g. <= 50 PHP), and Required Dietary Tag (e.g. 'Vegan')
SELECT
    m.id,
    m.name,
    m.price,
    v.name AS vendor_name,
    v.location AS vendor_location
FROM public.meals m
JOIN public.vendors v ON m.vendor_id = v.id
WHERE m.status = 'VERIFIED'
  AND m.price <= 50.00
  AND (
      m.name ILIKE '%monggo%'
      OR m.description ILIKE '%monggo%'
      OR v.name ILIKE '%monggo%'
  )
  AND EXISTS (
      SELECT 1
      FROM public.meal_dietary_restrictions mdr
      JOIN public.dietary_restrictions dr ON mdr.dietary_id = dr.id
      WHERE mdr.meal_id = m.id
        AND mdr.is_verified = 1
        AND LOWER(dr.name) = LOWER('Vegan')
  )
ORDER BY m.price ASC;

-- 2c. Record Student "I Chose This" Action
INSERT INTO public.meal_choices (id, meal_id, dedup_token)
VALUES (gen_random_uuid()::text, 'meal-1', 'student-session-token-001');

-- 2d. Submit a Student Safety / Inaccuracy Report
INSERT INTO public.meal_reports (id, reference_code, meal_id, category, description, optional_contact, status)
VALUES (
    gen_random_uuid()::text,
    'RPT-2026-' || FLOOR(1000 + RANDOM() * 9000)::text,
    'meal-2',
    'Incorrect ingredients',
    'Stall switched to regular wheat-based soy sauce today.',
    NULL,
    'PENDING'
)
RETURNING id, reference_code, status, submitted_at;

-- 2e. Admin Dashboard Summary Query (Counts by Status + Pending Reports)
SELECT
    COUNT(*) FILTER (WHERE status = 'VERIFIED') AS verified_meals,
    COUNT(*) FILTER (WHERE status = 'DRAFT') AS draft_meals,
    COUNT(*) FILTER (WHERE status = 'FLAGGED') AS flagged_meals,
    COUNT(*) FILTER (WHERE status = 'ARCHIVED') AS archived_meals,
    (SELECT COUNT(*) FROM public.meal_reports WHERE status = 'PENDING') AS pending_reports,
    (SELECT COUNT(*) FROM public.meal_choices) AS total_student_choices
FROM public.meals;

-- 2f. Admin Action: Flag a Meal & Log to Audit Trail (Transaction)
BEGIN;
UPDATE public.meals
SET status = 'FLAGGED',
    safety_notes = 'Temporarily pulled for re-inspection due to reported recipe change.',
    updated_at = NOW()
WHERE id = 'meal-2';

INSERT INTO public.admin_audit_logs (admin_id, admin_email, action, entity_type, entity_id, change_details)
VALUES (
    'admin-user-edoy',
    'edoygobole29@gmail.com',
    'FLAG_MEAL',
    'MEAL',
    'meal-2',
    '{"previous_status": "VERIFIED", "new_status": "FLAGGED", "reason": "Reported soy sauce change"}'::jsonb
);
COMMIT;
