import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { db } from '../db/database.js';

// Single authorized owner for Admin Dashboard access
export const PRIMARY_ADMIN_EMAIL = (
  process.env.ADMIN_ALLOWED_EMAIL || 'adminverifier@sorsu.com'
)
  .trim()
  .toLowerCase();

export const ADMIN_ALLOWLIST = [PRIMARY_ADMIN_EMAIL];

// Process-scoped HMAC signing secret (prefers server env var, falls back to random 32-byte key in memory)
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const revokedTokens = new Set();

export function isAuthorizedOwnerEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

/**
 * Hashes a password with a per-user random 16-byte salt using scrypt
 */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function isValidPasswordHash(storedHash) {
  if (typeof storedHash !== 'string' || !storedHash) return false;
  return (
    storedHash.startsWith('scrypt:') ||
    storedHash.startsWith('$2a$') ||
    storedHash.startsWith('$2b$') ||
    storedHash.startsWith('$2y$')
  );
}

/**
 * Constant-time verification of a password against a stored scrypt or bcrypt hash
 */
export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || !isValidPasswordHash(storedHash)) {
    return false;
  }

  if (
    storedHash.startsWith('$2a$') ||
    storedHash.startsWith('$2b$') ||
    storedHash.startsWith('$2y$')
  ) {
    try {
      return bcrypt.compareSync(password, storedHash);
    } catch (_e) {
      return false;
    }
  }

  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch (_e) {
    return false;
  }
}

/**
 * Constant-time string comparison (via SHA-256 digest so length is hidden)
 */
export function verifyConstantTimeSecret(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string' || !expected) {
    return false;
  }
  const candidateDigest = crypto.createHash('sha256').update(candidate).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(candidateDigest, expectedDigest);
}

/**
 * Issues a signed HMAC-SHA256 session token scoped strictly to the authorized owner
 */
export function issueSessionToken(adminUser) {
  const now = Date.now();
  const payload = {
    sub: adminUser.id,
    email: String(adminUser.email).trim().toLowerCase(),
    role: adminUser.role || 'admin',
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies an HMAC-SHA256 session token, expiration, revocation, and owner identity
 */
export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encodedPayload)
      .digest('base64url');
    const providedBuf = Buffer.from(providedSig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    );
    if (!payload || typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return null;
    }
    if (payload.jti && revokedTokens.has(payload.jti)) {
      return null;
    }
    if (!isAuthorizedOwnerEmail(payload.email)) {
      return null;
    }
    return payload;
  } catch (_e) {
    return null;
  }
}

export function revokeSessionToken(token) {
  const payload = verifySessionToken(token);
  if (payload?.jti) {
    revokedTokens.add(payload.jti);
    return true;
  }
  return false;
}

/**
 * Express authentication & authorization guard for all protected /api/admin/* endpoints
 */
export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentication required. Please sign in as the authorized administrator.',
    });
  }

  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({
      error: 'Invalid or expired administrator session. Please sign in again.',
    });
  }

  if (!isAuthorizedOwnerEmail(session.email)) {
    return res.status(403).json({
      error: 'Access denied. Only the authorized system owner can access the Admin Dashboard.',
    });
  }

  const admin = db
    .prepare(
      `SELECT id, email, displayName, role, createdAt, updatedAt FROM admins WHERE LOWER(email) = ?`
    )
    .get(PRIMARY_ADMIN_EMAIL);

  if (!admin) {
    return res.status(403).json({
      error: 'Access denied. Authorized owner account is not active.',
    });
  }

  req.adminUser = admin;
  req.adminSession = session;
  next();
}
