import { db, initializeDatabase, logAdminAction } from './database.js';

export function seedDatabase(force = false) {
  initializeDatabase();

  const SEED_MEAL_PHOTOS = {
    'meal-1': '/assets/aistudio/Ginisang_Monggo_with_Malunggay__Pork-Free__ad6fe8c0.jpg',
    'meal-2': '/assets/aistudio/Crispy_Tokwa_Bites_with_Calamansi-Glaze_6a6dbc15.jpg',
    'meal-3': '/assets/aistudio/Halal_Chicken_Inasal_Rice_Bowl_b641a195.jpg',
    'meal-4': '/assets/aistudio/Laing_na_Dahon_ng_Gabi__Pure_Coconut_Milk__d687dea6.jpg',
    'meal-5': '/assets/aistudio/Plain_Steamed_Lugaw_with_Toasted_Garlic_1c8a1959.jpg',
    'meal-6': '/assets/aistudio/Vegetable_Bihon_Guisado_ccc7febd.jpg',
    'meal-7': '/assets/aistudio/Halal_Beef_Kebab_Plate_aa4b1119.jpg',
    'meal-flagged-1': '/assets/aistudio/Plain_Steamed_Lugaw_with_Toasted_Garlic_1c8a1959.jpg',
  };

  const mealCount = db.prepare(`SELECT COUNT(*) as count FROM meals`).get().count;
  if (mealCount > 0 && !force) {
    const updatePhoto = db.prepare(`
      UPDATE meals
      SET imageUrl = ?
      WHERE id = ? AND (imageUrl IS NULL OR imageUrl = '' OR imageUrl LIKE '%unsplash.com%')
    `);
    for (const [mealId, photoPath] of Object.entries(SEED_MEAL_PHOTOS)) {
      updatePhoto.run(photoPath, mealId);
    }
    db.prepare(`
      UPDATE meals
      SET imageUrl = ''
      WHERE id = 'meal-draft-1' AND imageUrl LIKE '%unsplash.com%'
    `).run();
    return;
  }

  // Clear tables if force seeding
  if (force) {
    db.exec(`
      DELETE FROM meal_choices;
      DELETE FROM meal_reports;
      DELETE FROM meal_dietary_restrictions;
      DELETE FROM meal_allergens;
      DELETE FROM meal_ingredients;
      DELETE FROM dietary_restrictions;
      DELETE FROM allergens;
      DELETE FROM ingredients;
      DELETE FROM meals;
      DELETE FROM vendors;
      DELETE FROM admins;
      DELETE FROM admin_audit_logs;
    `);
  }

  const now = new Date().toISOString();

  // 1. Seed Administrators (Allowlist with secure default credential)
  const insertAdmin = db.prepare(`
    INSERT INTO admins (id, email, displayName, passwordHash, role, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const admin1Id = 'admin-user-edoy';
  const admin2Id = 'admin-sorsu-verifier';
  const defaultPassword = 'verifier2026';

  insertAdmin.run(
    admin1Id,
    'edoygobole29@gmail.com',
    'Edoy (Authorized Verifier)',
    defaultPassword,
    'admin',
    now,
    now
  );
  insertAdmin.run(
    admin2Id,
    'verifier.bulan@sorsu.edu.ph',
    'SorsU CICT Food Committee Verifier',
    defaultPassword,
    'verifier',
    now,
    now
  );

  // 2. Seed Vendors (SSU Bulan Campus food stalls)
  const insertVendor = db.prepare(`
    INSERT INTO vendors (id, name, location, description, contactPhone, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const vendors = [
    {
      id: 'ven-1',
      name: "Aling Nena's Lutong Bahay",
      location: 'Main University Canteen, Stall #1',
      description: 'Home-cooked traditional Bicolano vegetable and fish dishes for Bulan students.',
      contactPhone: '0917-123-4567',
    },
    {
      id: 'ven-2',
      name: 'Bulan Fresh Bites & Greens',
      location: 'CICT Building Kiosk, Ground Floor',
      description: 'Healthy, plant-based and vegetable merienda choices prepared daily.',
      contactPhone: '0928-555-8899',
    },
    {
      id: 'ven-3',
      name: "Manong Jun's Halal Grill & Carinderia",
      location: 'West Gate Food Alley, Stall #4',
      description: 'Certified halal-sourced beef, chicken, and vegetable viands without pork or lard.',
      contactPhone: '0905-333-2211',
    },
    {
      id: 'ven-4',
      name: 'Kasanggayahan Health Bowls',
      location: 'Student Activity Center, South Wing',
      description: 'Nutritious rice bowls, corn dishes, and allergen-conscious student meals.',
      contactPhone: '0919-444-7733',
    },
    {
      id: 'ven-5',
      name: "Nanay Elena's Merienda & Lugawan",
      location: 'Old Library Pavilion Kiosk',
      description: 'Budget-friendly warm rice porridge, boiled sweet potatoes, and saba bananas.',
      contactPhone: '0922-888-1122',
    },
  ];

  for (const v of vendors) {
    insertVendor.run(v.id, v.name, v.location, v.description, v.contactPhone, now, now);
  }

  // 3. Seed Dietary Restrictions
  const insertDietary = db.prepare(`
    INSERT INTO dietary_restrictions (id, name, description)
    VALUES (?, ?, ?)
  `);

  const dietaryList = [
    { id: 'diet-vegan', name: 'Vegan', description: 'Contains zero animal products, meat, dairy, eggs, or animal byproducts.' },
    { id: 'diet-vegetarian', name: 'Vegetarian', description: 'Meat-free dishes that may include dairy or eggs.' },
    { id: 'diet-gluten-free', name: 'Gluten-Free', description: 'Formulated without wheat, barley, rye, or common soy sauce containing wheat.' },
    { id: 'diet-lactose-free', name: 'Lactose-Free', description: 'Free of milk, cheese, butter, and mammalian dairy products.' },
    { id: 'diet-halal', name: 'Halal', description: 'Prepared in accordance with Islamic dietary laws, strictly no pork or alcohol cross-contamination.' },
    { id: 'diet-nut-free', name: 'Nut-Free', description: 'Free from peanuts, tree nuts, and peanut oils.' },
  ];

  for (const d of dietaryList) {
    insertDietary.run(d.id, d.name, d.description);
  }

  // 4. Seed Allergens
  const insertAllergen = db.prepare(`
    INSERT INTO allergens (id, name, description)
    VALUES (?, ?, ?)
  `);

  const allergenList = [
    { id: 'alg-peanuts', name: 'Peanuts', description: 'Peanut ingredients or peanut cooking oils' },
    { id: 'alg-tree-nuts', name: 'Tree Nuts', description: 'Cashews, pili nuts, almonds, walnuts' },
    { id: 'alg-dairy', name: 'Dairy / Milk', description: 'Cow milk, butter, condensed milk, cheese' },
    { id: 'alg-eggs', name: 'Eggs', description: 'Chicken or duck egg products' },
    { id: 'alg-wheat', name: 'Wheat / Gluten', description: 'Wheat flour, traditional soy sauce, noodles' },
    { id: 'alg-soy', name: 'Soy', description: 'Soybeans, tofu, tokwa, soy sauce' },
    { id: 'alg-fish', name: 'Fish', description: 'Fresh fish, patis (fish sauce), bagoong isda' },
    { id: 'alg-shellfish', name: 'Shellfish', description: 'Shrimp, crab, alamang (shrimp paste)' },
  ];

  for (const a of allergenList) {
    insertAllergen.run(a.id, a.name, a.description);
  }

  // Helper for ingredients
  const insertIng = db.prepare(`
    INSERT OR IGNORE INTO ingredients (id, name) VALUES (?, ?)
  `);
  const getIngId = (name) => {
    const clean = name.trim().toLowerCase();
    const existing = db.prepare(`SELECT id FROM ingredients WHERE LOWER(name) = ?`).get(clean);
    if (existing) return existing.id;
    const newId = 'ing-' + Math.random().toString(36).substring(2, 9);
    insertIng.run(newId, name.trim());
    return newId;
  };

  // 5. Seed Meals
  const insertMeal = db.prepare(`
    INSERT INTO meals (
      id, vendorId, name, description, price, imageUrl, status,
      verificationNotes, verifiedByAdminId, verifiedAt, safetyNotes,
      isSampleSeed, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const linkIngredient = db.prepare(`
    INSERT OR IGNORE INTO meal_ingredients (mealId, ingredientId, isKeyIngredient)
    VALUES (?, ?, ?)
  `);

  const linkAllergen = db.prepare(`
    INSERT OR IGNORE INTO meal_allergens (mealId, allergenId, severity)
    VALUES (?, ?, ?)
  `);

  const linkDietary = db.prepare(`
    INSERT OR IGNORE INTO meal_dietary_restrictions (mealId, dietaryId, verifiedByAdminId, reviewNotes, isVerified)
    VALUES (?, ?, ?, ?, 1)
  `);

  const sampleMeals = [
    {
      id: 'meal-1',
      vendorId: 'ven-1',
      name: 'Ginisang Monggo with Malunggay (Pork-Free)',
      description: 'Mung bean stew simmered with fresh homegrown moringa leaves, ripe native tomatoes, garlic, and onions. Cooked in vegetable oil with no meat or fish broth.',
      price: 35.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-1'],
      status: 'VERIFIED',
      verificationNotes: 'Vendor recipe reviewed in-person at Bulan Campus Canteen Stall 1. Confirmed zero pork or pork broth used. Prepared in separate vegetable pot.',
      verifiedByAdminId: admin1Id,
      verifiedAt: '2026-10-15T09:30:00Z',
      safetyNotes: 'Cooked on a dedicated vegetable stove. Soy sauce is not used; seasoned with iodized rock salt.',
      isSampleSeed: 1,
      ingredients: ['Green mung beans', 'Fresh malunggay leaves', 'Native tomatoes', 'Red onions', 'Garlic', 'Pure coconut cooking oil', 'Iodized salt'],
      allergens: [],
      dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Lactose-Free', 'Nut-Free'],
      initialChoices: 34,
    },
    {
      id: 'meal-2',
      vendorId: 'ven-2',
      name: 'Crispy Tokwa Bites with Calamansi-Glaze',
      description: 'Golden fried local soybean bean curd tossed in fresh Bulan calamansi juice, mild native chili, and gluten-free tamari reduction.',
      price: 40.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-2'],
      status: 'VERIFIED',
      verificationNotes: 'CICT Kiosk inspected. Vendor uses dedicated non-GMO local tofu and single-use vegetable oil.',
      verifiedByAdminId: admin2Id,
      verifiedAt: '2026-10-18T14:15:00Z',
      safetyNotes: 'Contains Soy. Fryer oil is reserved exclusively for tofu and vegetable lumpia.',
      isSampleSeed: 1,
      ingredients: ['Fresh soy tofu (Tokwa)', 'Bulan calamansi citrus', 'Cornstarch', 'Red bird-eye chili', 'Gluten-free soy sauce', 'Vegetable oil'],
      allergens: ['Soy'],
      dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Lactose-Free', 'Nut-Free'],
      initialChoices: 48,
    },
    {
      id: 'meal-3',
      vendorId: 'ven-3',
      name: 'Halal Chicken Inasal Rice Bowl',
      description: 'Marinated chicken breast skewers grilled over charcoal with lemongrass, ginger, annatto oil, and calamansi. Served with steaming garlic rice.',
      price: 65.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-3'],
      status: 'VERIFIED',
      verificationNotes: 'Manong Jun presented certified Halal poultry delivery invoices. Separate halal charcoal grill and separate utensils verified.',
      verifiedByAdminId: admin1Id,
      verifiedAt: '2026-10-20T11:00:00Z',
      safetyNotes: 'Strict Halal protocol observed. No alcohol or pork stored within the stall.',
      isSampleSeed: 1,
      ingredients: ['Halal chicken breast', 'Tanglad (Lemongrass)', 'Native ginger', 'Achuete (Annatto) oil', 'Calamansi', 'Sinandomeng rice', 'Garlic'],
      allergens: [],
      dietary: ['Halal', 'Gluten-Free', 'Lactose-Free', 'Nut-Free'],
      initialChoices: 82,
    },
    {
      id: 'meal-4',
      vendorId: 'ven-4',
      name: 'Laing na Dahon ng Gabi (Pure Coconut Milk & Chili)',
      description: 'Sun-dried taro leaves slowly simmered in thick coconut cream (kakang gata), ginger, garlic, and sili. Made strictly without pork or shrimp paste.',
      price: 45.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-4'],
      status: 'VERIFIED',
      verificationNotes: 'Checked ingredients batch in Student Center South Wing. Vendor verified no bagoong (alamang) or dried fish used.',
      verifiedByAdminId: admin2Id,
      verifiedAt: '2026-10-22T08:45:00Z',
      safetyNotes: 'Natural rich coconut milk. No crustacean products.',
      isSampleSeed: 1,
      ingredients: ['Dried taro leaves (Dahon ng Gabi)', 'Pure coconut milk (Gata)', 'Native ginger', 'Garlic', 'Siling haba (Finger chili)', 'Sea salt'],
      allergens: [],
      dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Lactose-Free', 'Nut-Free', 'Halal'],
      initialChoices: 61,
    },
    {
      id: 'meal-5',
      vendorId: 'ven-5',
      name: 'Plain Steamed Lugaw with Toasted Garlic & Calamansi',
      description: 'Traditional comforting rice congee gently cooked with ginger and scallions. Served with fresh calamansi and golden toasted garlic.',
      price: 25.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-5'],
      status: 'VERIFIED',
      verificationNotes: 'Nanay Elena verified base is pure water, ginger, and local Dinorado rice with no chicken bouillon cubes or MSG.',
      verifiedByAdminId: admin1Id,
      verifiedAt: '2026-10-23T07:15:00Z',
      safetyNotes: 'Extremely mild, easy to digest, zero dairy or gluten.',
      isSampleSeed: 1,
      ingredients: ['Dinorado rice', 'Fresh ginger root', 'Fried garlic flakes', 'Spring onions', 'Fresh calamansi', 'Pure water', 'Salt'],
      allergens: [],
      dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Lactose-Free', 'Nut-Free', 'Halal'],
      initialChoices: 95,
    },
    {
      id: 'meal-6',
      vendorId: 'ven-2',
      name: 'Vegetable Bihon Guisado',
      description: 'Gluten-free rice vermicelli noodles wok-stirred with fresh cabbage, shredded carrots, chayote, and green beans in vegetable seasoning.',
      price: 35.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-6'],
      status: 'VERIFIED',
      verificationNotes: 'Ingredients verified at Bulan Fresh Bites. Rice vermicelli noodles checked for 100% rice flour purity.',
      verifiedByAdminId: admin2Id,
      verifiedAt: '2026-10-24T10:00:00Z',
      safetyNotes: 'Cooked on a clean wok with vegetable oil. Free of egg and dairy.',
      isSampleSeed: 1,
      ingredients: ['100% Rice bihon noodles', 'Shredded Baguio cabbage', 'Carrots', 'Sayote (Chayote)', 'Baguio beans', 'Garlic', 'Vegetable stock'],
      allergens: [],
      dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Lactose-Free', 'Nut-Free'],
      initialChoices: 27,
    },
    {
      id: 'meal-7',
      vendorId: 'ven-3',
      name: 'Halal Spiced Beef Kebab with Turmeric Rice',
      description: 'Lean minced beef marinated in cumin, coriander, and native onions, char-grilled and served with golden turmeric jasmine rice.',
      price: 75.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-7'],
      status: 'VERIFIED',
      verificationNotes: 'Halal certificate checked for beef supplier. Turmeric rice prepared with real luyang dilaw (raw turmeric), not artificial dye.',
      verifiedByAdminId: admin1Id,
      verifiedAt: '2026-10-25T13:30:00Z',
      safetyNotes: 'Zero peanut or tree nut traces. Egg-free formulation.',
      isSampleSeed: 1,
      ingredients: ['Halal ground beef', 'Turmeric powder', 'Cumin', 'Coriander', 'Red onions', 'Garlic', 'Jasmine rice', 'Olive oil'],
      allergens: [],
      dietary: ['Halal', 'Gluten-Free', 'Lactose-Free', 'Nut-Free'],
      initialChoices: 53,
    },
    {
      id: 'meal-draft-1',
      vendorId: 'ven-1',
      name: 'Tortang Talong with Tomato Salsa (Under Review)',
      description: 'Roasted eggplant coated with beaten eggs and pan-fried. Awaiting allergen inspection on seasoning oil.',
      price: 35.0,
      imageUrl: '',
      status: 'DRAFT',
      verificationNotes: 'Pending vendor check on shared griddle cross-contact with shrimp paste.',
      verifiedByAdminId: null,
      verifiedAt: null,
      safetyNotes: 'Not yet verified. Do not consume if you have severe egg or fish allergies.',
      isSampleSeed: 1,
      ingredients: ['Eggplant (Talong)', 'Chicken eggs', 'Tomatoes', 'Onions', 'Cooking oil'],
      allergens: ['Eggs'],
      dietary: ['Vegetarian', 'Gluten-Free', 'Lactose-Free'],
      initialChoices: 0,
    },
    {
      id: 'meal-flagged-1',
      vendorId: 'ven-5',
      name: 'Arroz Caldo with Toasted Garlic (FLAGGED FOR REVIEW)',
      description: 'Warm chicken and ginger rice broth. Flagged after student report indicated presence of non-declared chicken liver garnish.',
      price: 30.0,
      imageUrl: SEED_MEAL_PHOTOS['meal-flagged-1'],
      status: 'FLAGGED',
      verificationNotes: 'Flagged on 2026-10-26 due to student report RPT-2026-0012 regarding unlisted organ meats.',
      verifiedByAdminId: admin1Id,
      verifiedAt: '2026-10-10T12:00:00Z',
      safetyNotes: 'Listing temporarily withdrawn from public directory while vendor confirms recipe.',
      isSampleSeed: 1,
      ingredients: ['Rice', 'Chicken broth', 'Ginger', 'Garlic flakes', 'Spring onions'],
      allergens: [],
      dietary: ['Gluten-Free', 'Lactose-Free'],
      initialChoices: 12,
    },
  ];

  for (const m of sampleMeals) {
    insertMeal.run(
      m.id,
      m.vendorId,
      m.name,
      m.description,
      m.price,
      m.imageUrl,
      m.status,
      m.verificationNotes || null,
      m.verifiedByAdminId || null,
      m.verifiedAt || null,
      m.safetyNotes || null,
      m.isSampleSeed,
      now,
      now
    );

    for (const ingName of m.ingredients) {
      const ingId = getIngId(ingName);
      linkIngredient.run(m.id, ingId, 1);
    }

    for (const algName of m.allergens) {
      const alg = db.prepare(`SELECT id FROM allergens WHERE name = ?`).get(algName);
      if (alg) {
        linkAllergen.run(m.id, alg.id, 'CONTAINS');
      }
    }

    for (const dietName of m.dietary) {
      const diet = db.prepare(`SELECT id FROM dietary_restrictions WHERE name = ?`).get(dietName);
      if (diet) {
        linkDietary.run(m.id, diet.id, m.verifiedByAdminId || admin1Id, 'Verified during seed init');
      }
    }

    if (m.initialChoices > 0) {
      const insertChoice = db.prepare(`
        INSERT INTO meal_choices (id, mealId, dedupToken, createdAt)
        VALUES (?, ?, ?, ?)
      `);
      for (let i = 0; i < m.initialChoices; i++) {
        insertChoice.run(
          `choice-${m.id}-${i}`,
          m.id,
          `token-sample-${i}`,
          new Date(Date.now() - (i % 7) * 86400000).toISOString()
        );
      }
    }
  }

  // 6. Seed Sample Reports
  const insertReport = db.prepare(`
    INSERT INTO meal_reports (
      id, referenceCode, mealId, category, description, optionalContact,
      status, adminNotes, resolvedByAdminId, resolvedAt, submittedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertReport.run(
    'rpt-1',
    'RPT-2026-0012',
    'meal-flagged-1',
    'Incorrect ingredients',
    'The stall added fried chicken liver as a topping today, but the ingredients list only mentions chicken breast broth.',
    'student.cict@sorsu.edu.ph',
    'UNDER_REVIEW',
    'Listing has been FLAGGED automatically. Team will interview Nanay Elena at Bulan Pavilion tomorrow morning.',
    admin1Id,
    null,
    '2026-10-26T11:20:00Z'
  );

  insertReport.run(
    'rpt-2',
    'RPT-2026-0008',
    'meal-1',
    'Incorrect price',
    'Price increased from ₱30 to ₱35 starting this month due to mung bean ingredient costs.',
    null,
    'RESOLVED',
    'Verified price change with Aling Nena. Updated meal price from ₱30 to ₱35 in system.',
    admin2Id,
    '2026-10-16T08:00:00Z',
    '2026-10-15T15:40:00Z'
  );

  insertReport.run(
    'rpt-3',
    'RPT-2026-0015',
    'meal-2',
    'Other',
    'Can you verify if the calamansi dip has any MSG or artificial powder?',
    'anonymous_student',
    'PENDING',
    null,
    null,
    null,
    '2026-10-27T09:15:00Z'
  );

  // 7. Seed Admin Audit Logs
  logAdminAction(
    admin1Id,
    'edoygobole29@gmail.com',
    'VERIFY_MEAL',
    'MEAL',
    'meal-1',
    { status: 'VERIFIED', notes: 'Completed in-person recipe audit with Aling Nena' }
  );

  logAdminAction(
    admin1Id,
    'edoygobole29@gmail.com',
    'FLAG_MEAL',
    'MEAL',
    'meal-flagged-1',
    { status: 'FLAGGED', reason: 'Student report RPT-2026-0012 regarding undeclared toppings' }
  );
}
