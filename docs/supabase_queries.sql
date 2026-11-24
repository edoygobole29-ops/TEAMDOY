-- ==============================================================================
-- CAMPUS MEAL GUIDE — SUPABASE DATA QUERIES (SEED + CRUD + FILTERING)
-- Run docs/supabase_setup.sql first, then run these queries in Supabase SQL Editor.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SEED INITIAL DATA (Admins, Vendors, Dietary, Allergens, Meals)
-- ------------------------------------------------------------------------------

-- 1a. Authorized Owner / Admin (and clean up legacy admin rows)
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

-- 1b. Campus Food Vendors
INSERT INTO public.vendors (id, name, location, description, contact_phone) VALUES
('ven-1', 'Biglang Liko', 'SSU Bulan Campus, Biglang Liko Area', 'Local campus food stall serving affordable home-cooked rice meals, lugaw, and student snacks.', '0917-123-4567'),
('ven-2', 'School Canteen', 'SSU Bulan Main School Canteen', 'Main campus canteen offering everyday Filipino viands, vegetable dishes, and noodle bowls.', '0928-555-8899'),
('ven-3', 'Java Rice', 'SSU Bulan Campus, Java Rice Stall', 'Campus food stall specializing in spiced rice bowls, grilled halal chicken, and beef kebab plates.', '0905-333-2211')
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    location = EXCLUDED.location,
    description = EXCLUDED.description,
    contact_phone = EXCLUDED.contact_phone;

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
    'meal-1', 'ven-2',
    'Ginisang Monggo with Malunggay (Pork-Free)',
    'Mung bean stew simmered with fresh homegrown moringa leaves, ripe native tomatoes, garlic, and onions. Cooked in vegetable oil with no meat or fish broth.',
    35.00,
    '/assets/aistudio/Ginisang_Monggo_with_Malunggay__Pork-Free__ad6fe8c0.jpg',
    'VERIFIED',
    'Vendor recipe reviewed in-person at School Canteen. Confirmed zero pork or pork broth used. Prepared in separate vegetable pot.',
    'admin-user-edoy', '2026-10-15T09:30:00Z',
    'Cooked on a dedicated vegetable stove. Soy sauce is not used; seasoned with iodized rock salt.', 1
),
(
    'meal-2', 'ven-1',
    'Crispy Tokwa Bites with Calamansi-Glaze',
    'Golden fried local soybean bean curd tossed in fresh Bulan calamansi juice, mild native chili, and gluten-free tamari reduction.',
    40.00,
    '/assets/aistudio/Crispy_Tokwa_Bites_with_Calamansi-Glaze_6a6dbc15.jpg',
    'VERIFIED',
    'Biglang Liko stall inspected. Vendor uses dedicated non-GMO local tofu and single-use vegetable oil.',
    'admin-user-edoy', '2026-10-18T14:15:00Z',
    'Contains Soy. Fryer oil is reserved exclusively for tofu and vegetable lumpia.', 1
),
(
    'meal-3', 'ven-3',
    'Halal Chicken Inasal Rice Bowl',
    'Marinated chicken breast skewers grilled over charcoal with lemongrass, ginger, annatto oil, and calamansi. Served with steaming garlic rice.',
    65.00,
    '/assets/aistudio/Halal_Chicken_Inasal_Rice_Bowl_b641a195.jpg',
    'VERIFIED',
    'Java Rice stall presented certified Halal poultry delivery invoices. Separate halal charcoal grill and separate utensils verified.',
    'admin-user-edoy', '2026-10-20T11:00:00Z',
    'Strict Halal protocol observed. No alcohol or pork stored within the stall.', 1
),
(
    'meal-4', 'ven-2',
    'Laing na Dahon ng Gabi (Pure Coconut Milk & Chili)',
    'Sun-dried taro leaves slowly simmered in thick coconut cream (kakang gata), ginger, garlic, and sili. Made strictly without pork or shrimp paste.',
    45.00,
    '/assets/aistudio/Laing_na_Dahon_ng_Gabi__Pure_Coconut_Milk__d687dea6.jpg',
    'VERIFIED',
    'Checked ingredients batch at School Canteen. Vendor verified no bagoong (alamang) or dried fish used.',
    'admin-user-edoy', '2026-10-22T08:45:00Z',
    'Natural rich coconut milk. No crustacean products.', 1
),
(
    'meal-5', 'ven-1',
    'Plain Steamed Lugaw with Toasted Garlic & Calamansi',
    'Traditional comforting rice congee gently cooked with ginger and scallions. Served with fresh calamansi and golden toasted garlic.',
    25.00,
    '/assets/aistudio/Plain_Steamed_Lugaw_with_Toasted_Garlic_1c8a1959.jpg',
    'VERIFIED',
    'Biglang Liko stall verified base is pure water, ginger, and local Dinorado rice with no chicken bouillon cubes or MSG.',
    'admin-user-edoy', '2026-10-23T07:15:00Z',
    'Extremely mild, easy to digest, zero dairy or gluten.', 1
),
(
    'meal-6', 'ven-2',
    'Vegetable Bihon Guisado',
    'Gluten-free rice vermicelli noodles wok-stirred with fresh cabbage, shredded carrots, chayote, and green beans in vegetable seasoning.',
    35.00,
    '/assets/aistudio/Vegetable_Bihon_Guisado_ccc7febd.jpg',
    'VERIFIED',
    'Ingredients verified at School Canteen. Rice vermicelli noodles checked for 100% rice flour purity.',
    'admin-user-edoy', '2026-10-24T10:00:00Z',
    'Cooked on a clean wok with vegetable oil. Free of egg and dairy.', 1
),
(
    'meal-7', 'ven-3',
    'Halal Spiced Beef Kebab with Turmeric Rice',
    'Lean minced beef marinated in cumin, coriander, and native onions, char-grilled and served with golden turmeric jasmine rice.',
    75.00,
    '/assets/aistudio/Halal_Beef_Kebab_Plate_aa4b1119.jpg',
    'VERIFIED',
    'Halal certificate checked for beef supplier at Java Rice. Turmeric rice prepared with real luyang dilaw (raw turmeric), not artificial dye.',
    'admin-user-edoy', '2026-10-25T13:30:00Z',
    'Zero peanut or tree nut traces. Egg-free formulation.', 1
),
(
    'meal-draft-1', 'ven-1',
    'Tortang Talong with Tomato Salsa (Under Review)',
    'Roasted eggplant coated with beaten eggs and pan-fried. Awaiting allergen inspection on seasoning oil.',
    35.00,
    '',
    'DRAFT',
    'Pending vendor check on shared griddle cross-contact with shrimp paste.',
    NULL, NULL,
    'Not yet verified. Do not consume if you have severe egg or fish allergies.', 1
),
(
    'meal-flagged-1', 'ven-2',
    'Arroz Caldo with Toasted Garlic (FLAGGED FOR REVIEW)',
    'Warm chicken and ginger rice broth. Flagged after student report indicated presence of non-declared chicken liver garnish.',
    30.00,
    '/assets/aistudio/Plain_Steamed_Lugaw_with_Toasted_Garlic_1c8a1959.jpg',
    'FLAGGED',
    'Flagged on 2026-10-26 due to student report RPT-2026-0012 regarding unlisted organ meats.',
    'admin-user-edoy', '2026-10-10T12:00:00Z',
    'Listing temporarily withdrawn from public directory while vendor confirms recipe.', 1
)
ON CONFLICT (id) DO NOTHING;

-- 1f. Link Meal Dietary Tags & Allergens
INSERT INTO public.meal_dietary_restrictions (meal_id, dietary_id, verified_by_admin_id, review_notes, is_verified) VALUES
('meal-1', 'diet-vegan', 'admin-user-edoy', 'Verified plant-based', 1),
('meal-1', 'diet-vegetarian', 'admin-user-edoy', 'Verified meat-free', 1),
('meal-1', 'diet-gluten-free', 'admin-user-edoy', 'No wheat/soy sauce', 1),
('meal-1', 'diet-lactose-free', 'admin-user-edoy', 'No dairy', 1),
('meal-1', 'diet-nut-free', 'admin-user-edoy', 'No nuts', 1),
('meal-2', 'diet-vegan', 'admin-user-edoy', 'Verified plant-based', 1),
('meal-2', 'diet-gluten-free', 'admin-user-edoy', 'Uses tamari', 1),
('meal-3', 'diet-halal', 'admin-user-edoy', 'Halal poultry verified', 1),
('meal-3', 'diet-gluten-free', 'admin-user-edoy', 'No wheat marinade', 1),
('meal-4', 'diet-vegan', 'admin-user-edoy', 'Pure gata base', 1),
('meal-4', 'diet-halal', 'admin-user-edoy', 'No pork/alcohol', 1),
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
    'adminverifier@sorsu.com',
    'FLAG_MEAL',
    'MEAL',
    'meal-2',
    '{"previous_status": "VERIFIED", "new_status": "FLAGGED", "reason": "Reported soy sauce change"}'::jsonb
);
COMMIT;
