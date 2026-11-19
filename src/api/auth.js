import { db } from '../db/database.js';

// Server-side allowlist for approved administrators
export const ADMIN_ALLOWLIST = [
  'edoygobole29@gmail.com',
  'verifier.bulan@sorsu.edu.ph',
  'admin@sorsu.edu.ph',
];

export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  let adminEmail = '';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    adminEmail = authHeader.replace('Bearer ', '').trim().toLowerCase();
  } else if (req.headers['x-admin-email']) {
    adminEmail = String(req.headers['x-admin-email']).trim().toLowerCase();
  }

  if (!adminEmail) {
    return res.status(401).json({
      error: 'Authentication required. Missing administrator credentials.',
    });
  }

  // Check allowlist on the server
  const isAllowed = ADMIN_ALLOWLIST.some(
    (allowed) => allowed.toLowerCase() === adminEmail
  );

  if (!isAllowed) {
    return res.status(403).json({
      error: `Access denied. Email '${adminEmail}' is not in the approved administrator allowlist.`,
    });
  }

  // Lookup in DB or create entry if missing
  let admin = db
    .prepare(`SELECT * FROM admins WHERE LOWER(email) = ?`)
    .get(adminEmail);

  if (!admin) {
    const id = 'admin-' + Math.random().toString(36).substring(2, 9);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO admins (id, email, displayName, role, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, adminEmail, adminEmail.split('@')[0], 'admin', now, now);
    admin = db.prepare(`SELECT * FROM admins WHERE id = ?`).get(id);
  }

  req.adminUser = admin;
  next();
}
