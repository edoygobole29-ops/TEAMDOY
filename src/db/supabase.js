import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const { Pool } = pg;

// Credentials provided for Supabase project kjnfbawooyrurpxmlbgw
const DEFAULT_SUPABASE_URL = 'https://kjnfbawooyrurpxmlbgw.supabase.co';
const DEFAULT_ANON_KEY = 'sb_publishable_ONVRc0lLpBNcyPJc72SW1Q_tTtlhrQ0';
const DEFAULT_SERVICE_KEY = 'sb_secret_KfSsxcEmeu_23yE53hHklA_7KhT3h7w';

function normalizeSupabaseUrl(rawUrl) {
  if (!rawUrl) return DEFAULT_SUPABASE_URL;
  const trimmed = String(rawUrl).trim();
  try {
    return new URL(trimmed).origin;
  } catch (_e) {
    return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  }
}

const supabaseUrl = normalizeSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL
);
const supabaseAnonKey = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  DEFAULT_ANON_KEY
).trim();
const supabaseServiceKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY || DEFAULT_SERVICE_KEY
).trim();
const supabaseDbUrl = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;

export const supabaseConfig = {
  url: supabaseUrl,
  anonKey: supabaseAnonKey,
  serviceKey: supabaseServiceKey,
  databaseUrl: supabaseDbUrl,
  isConfigured: !!(supabaseUrl && supabaseAnonKey) || !!supabaseDbUrl,
  mode: supabaseDbUrl
    ? 'supabase_pool'
    : supabaseUrl && supabaseAnonKey
    ? 'supabase_api'
    : 'local_sqlite_fallback',
};

// Supabase JS Client (public / anon)
export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;

// Supabase Admin/Service Client (for backend sync / administrative queries)
export const supabaseAdmin =
  supabaseUrl && supabaseServiceKey
    ? createClient(supabaseUrl, supabaseServiceKey)
    : supabase;

// PostgreSQL Pooled Connection (SQL over TCP pooled connection to Supabase)
let supabasePgPool = null;
if (supabaseDbUrl) {
  try {
    supabasePgPool = new Pool({
      connectionString: supabaseDbUrl,
      max: 10,
      ssl: { rejectUnauthorized: false },
    });
  } catch (err) {
    console.error('Failed to initialize Supabase PG pool:', err);
  }
}

export { supabasePgPool };
