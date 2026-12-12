import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_DIR = path.resolve(process.cwd(), '.data');
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}
const DB_PATH = path.join(DB_DIR, 'campus_meal_guide.db');

function openDatabase() {
  const instance = new Database(DB_PATH);
  instance.pragma('busy_timeout = 5000');
  try {
    instance.pragma('wal_checkpoint(TRUNCATE)');
  } catch (_e) {
    // Ignore if database was not previously in WAL mode
  }
  instance.pragma('journal_mode = DELETE');
  instance.pragma('foreign_keys = ON');
  return instance;
}

let dbInstance;
try {
  dbInstance = openDatabase();
} catch (err) {
  if (err?.code === 'SQLITE_CORRUPT' || err?.message?.includes('malformed')) {
    console.warn('Detected malformed SQLite database, recreating clean database...');
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const target = DB_PATH + suffix;
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    }
    dbInstance = openDatabase();
  } else {
    throw err;
  }
}

export const db = dbInstance;

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id TEXT PRIMARY KEY,
      googleSubjectId TEXT,
      email TEXT UNIQUE NOT NULL,
      displayName TEXT NOT NULL,
      passwordHash TEXT,
      role TEXT NOT NULL DEFAULT 'verifier',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT,
      contactPhone TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meals (
      id TEXT PRIMARY KEY,
      vendorId TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL,
      imageUrl TEXT,
      status TEXT NOT NULL CHECK(status IN ('DRAFT', 'VERIFIED', 'FLAGGED', 'ARCHIVED')),
      verificationNotes TEXT,
      verifiedByAdminId TEXT REFERENCES admins(id) ON DELETE SET NULL,
      verifiedAt TEXT,
      safetyNotes TEXT,
      isSampleSeed INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      archivedAt TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_meals_status ON meals(status);
    CREATE INDEX IF NOT EXISTS idx_meals_vendorId ON meals(vendorId);

    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meal_ingredients (
      mealId TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
      ingredientId TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
      isKeyIngredient INTEGER DEFAULT 0,
      PRIMARY KEY (mealId, ingredientId)
    );

    CREATE TABLE IF NOT EXISTS allergens (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS meal_allergens (
      mealId TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
      allergenId TEXT NOT NULL REFERENCES allergens(id) ON DELETE CASCADE,
      severity TEXT DEFAULT 'CONTAINS',
      PRIMARY KEY (mealId, allergenId)
    );

    CREATE TABLE IF NOT EXISTS dietary_restrictions (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS meal_dietary_restrictions (
      mealId TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
      dietaryId TEXT NOT NULL REFERENCES dietary_restrictions(id) ON DELETE CASCADE,
      verifiedByAdminId TEXT REFERENCES admins(id),
      reviewNotes TEXT,
      isVerified INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (mealId, dietaryId)
    );

    CREATE TABLE IF NOT EXISTS meal_reports (
      id TEXT PRIMARY KEY,
      referenceCode TEXT UNIQUE NOT NULL,
      mealId TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      optionalContact TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED')),
      adminNotes TEXT,
      resolvedByAdminId TEXT REFERENCES admins(id) ON DELETE SET NULL,
      resolvedAt TEXT,
      submittedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reports_status ON meal_reports(status);
    CREATE INDEX IF NOT EXISTS idx_reports_mealId ON meal_reports(mealId);

    CREATE TABLE IF NOT EXISTS meal_choices (
      id TEXT PRIMARY KEY,
      mealId TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
      dedupToken TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_choices_mealId ON meal_choices(mealId);

    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      adminId TEXT NOT NULL,
      adminEmail TEXT NOT NULL,
      action TEXT NOT NULL,
      entityType TEXT NOT NULL,
      entityId TEXT NOT NULL,
      changeDetails TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_createdAt ON admin_audit_logs(createdAt DESC);

    CREATE TABLE IF NOT EXISTS meal_photos (
      filename TEXT PRIMARY KEY,
      mimeType TEXT NOT NULL,
      dataBase64 TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
  `);

  try {
    db.exec('ALTER TABLE admins ADD COLUMN passwordHash TEXT;');
  } catch (_e) {
    // Column already exists
  }

  // Security hygiene: remove any legacy plaintext passwords and non-owner admin rows
  const ownerEmail = (process.env.ADMIN_ALLOWED_EMAIL || 'adminverifier@sorsu.com')
    .trim()
    .toLowerCase();
  const nowHygiene = new Date().toISOString();
  const targetExists = db
    .prepare(`SELECT id FROM admins WHERE LOWER(email) = ?`)
    .get(ownerEmail);
  if (!targetExists) {
    db.prepare(
      `UPDATE admins SET email = ?, displayName = 'Authorized Verifier', passwordHash = NULL, updatedAt = ? WHERE id = 'admin-user-edoy'`
    ).run(ownerEmail, nowHygiene);
  }
  db.prepare(
    `UPDATE admin_audit_logs SET adminEmail = ? WHERE LOWER(adminEmail) = 'edoygobole29@gmail.com'`
  ).run(ownerEmail);
  db.prepare(
    `UPDATE admins
     SET passwordHash = NULL
     WHERE passwordHash IS NOT NULL
       AND passwordHash NOT LIKE 'scrypt:%'
       AND passwordHash NOT LIKE '$2a$%'
       AND passwordHash NOT LIKE '$2b$%'
       AND passwordHash NOT LIKE '$2y$%'`
  ).run();
  db.prepare(`DELETE FROM admins WHERE LOWER(email) != ?`).run(ownerEmail);
}

// Helper functions for API controllers
export function getMealDetails(id) {
  const meal = db
    .prepare(
      `
    SELECT m.*, v.name as vendorName, v.location as vendorLocation, a.displayName as verifiedByAdminName
    FROM meals m
    JOIN vendors v ON m.vendorId = v.id
    LEFT JOIN admins a ON m.verifiedByAdminId = a.id
    WHERE m.id = ?
  `
    )
    .get(id);

  if (!meal) return null;

  // Fetch ingredients
  const ingredients = db
    .prepare(
      `
    SELECT i.name FROM meal_ingredients mi
    JOIN ingredients i ON mi.ingredientId = i.id
    WHERE mi.mealId = ?
    ORDER BY mi.isKeyIngredient DESC, i.name ASC
  `
    )
    .all(id)
    .map((r) => r.name);

  // Fetch allergens
  const allergens = db
    .prepare(
      `
    SELECT a.name FROM meal_allergens ma
    JOIN allergens a ON ma.allergenId = a.id
    WHERE ma.mealId = ?
    ORDER BY a.name ASC
  `
    )
    .all(id)
    .map((r) => r.name);

  // Fetch dietary classifications
  const dietaryRestrictions = db
    .prepare(
      `
    SELECT dr.name FROM meal_dietary_restrictions mdr
    JOIN dietary_restrictions dr ON mdr.dietaryId = dr.id
    WHERE mdr.mealId = ? AND mdr.isVerified = 1
    ORDER BY dr.name ASC
  `
    )
    .all(id)
    .map((r) => r.name);

  // Fetch choice count
  const choiceRow = db
    .prepare(`SELECT COUNT(*) as count FROM meal_choices WHERE mealId = ?`)
    .get(id);

  return {
    ...meal,
    ingredients,
    allergens,
    dietaryRestrictions,
    choiceCount: choiceRow?.count || 0,
  };
}

export function logAdminAction(
  adminId,
  adminEmail,
  action,
  entityType,
  entityId,
  changeDetails
) {
  const id = 'audit-' + Math.random().toString(36).substring(2, 10);
  const createdAt = new Date().toISOString();
  db.prepare(
    `
    INSERT INTO admin_audit_logs (id, adminId, adminEmail, action, entityType, entityId, changeDetails, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    id,
    adminId,
    adminEmail,
    action,
    entityType,
    entityId,
    JSON.stringify(changeDetails),
    createdAt
  );
}
