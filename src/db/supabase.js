import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const { Pool } = pg;

function normalizeSupabaseUrl(rawUrl) {
  if (!rawUrl) return '';
  const trimmed = String(rawUrl).trim();
  try {
    return new URL(trimmed).origin;
  } catch (_e) {
    return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  }
}

const supabaseUrl = normalizeSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
);
const supabaseAnonKey = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
const supabaseServiceKey = (
  process.env.SUPABASE_SERVICE_ROLE_KEY || ''
).trim();
const supabaseDbUrl = (
  process.env.SUPABASE_DB_URL ||
  process.env.DATABASE_URL ||
  ''
).trim();

export const supabaseConfig = {
  url: supabaseUrl,
  isConfigured: !!(supabaseUrl && (supabaseAnonKey || supabaseServiceKey)) || !!supabaseDbUrl,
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

// Supabase Admin/Service Client (only when service role key is provided via server env)
export const supabaseAdmin =
  supabaseUrl && supabaseServiceKey
    ? createClient(supabaseUrl, supabaseServiceKey)
    : null;

// PostgreSQL Pooled Connection (SQL over TCP pooled connection to Supabase)
let supabasePgPool = null;
if (supabaseDbUrl) {
  try {
    supabasePgPool = new Pool({
      connectionString: supabaseDbUrl,
      max: 10,
      connectionTimeoutMillis: 5000,
      query_timeout: 12000,
      idleTimeoutMillis: 30000,
      ssl: { rejectUnauthorized: false },
    });
    supabasePgPool.on('error', (err) => {
      console.warn('Supabase PG pool error:', err?.message || err);
    });
  } catch (err) {
    console.error('Failed to initialize Supabase PG pool:', err);
  }
}

export { supabasePgPool };
