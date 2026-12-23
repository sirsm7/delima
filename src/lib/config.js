import { createClient } from '@supabase/supabase-js';

const IDB_STORES = Object.freeze({
  DASHBOARD_CACHE: 'dashboard_cache',
  SCHOOL_USERS: 'school_users_cache'
});

const IDB_CONFIG = Object.freeze({
  DB_NAME: 'delima_hybrid_db',
  DB_VERSION: 2,
  STORES: IDB_STORES,
  DEFAULT_TTL_MS: 15 * 60 * 1000
});

const REALTIME_CONFIG = Object.freeze({
  PRESENCE_CHANNEL: 'dashboard-viewers',
  TABLE_WATCH_SEKOLAH: 'delima_data_sekolah'
});

const originBase = typeof window !== 'undefined' && window.location
  ? window.location.origin
  : '';

const BASE_CONFIG = Object.freeze({
  SUPABASE_URL: originBase ? `${originBase}/api` : '/api',
  SUPABASE_ANON_KEY: 'cloudflare-proxy-managed',
  SUPABASE_SCHEMA: 'delima_data',
  DASHBOARD_TITLE: 'Dashboard ID DELIMa Jabatan Pendidikan Negeri',
  TURNSTILE_SITE_KEY: '',
  TURNSTILE_ENABLED: true,
  IDB: IDB_CONFIG,
  REALTIME: REALTIME_CONFIG
});

let resolvedEnv = BASE_CONFIG;
let envPromise = null;
let supabaseClientInstance = null;

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function loadRuntimeConfig() {
  const response = await fetch('/api/config', {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json'
    }
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error('Respons konfigurasi pelayan /api/config tidak sah.');
  }

  if (!response.ok || !payload || payload.success !== true) {
    const errDetail = payload && (payload.error || payload.message)
      ? String(payload.error || payload.message)
      : 'Gagal memuat konfigurasi persekitaran daripada pelayan.';
    throw new Error(errDetail);
  }

  if (
    !payload.SUPABASE_URL ||
    !payload.SUPABASE_ANON_KEY ||
    !payload.SUPABASE_SCHEMA ||
    !payload.TURNSTILE_SITE_KEY
  ) {
    throw new Error('Konfigurasi pelayan tidak lengkap: kunci wajib tiada.');
  }

  const supabaseUrl = String(payload.SUPABASE_URL).trim().replace(/\/+$/, '');
  if (!isValidHttpUrl(supabaseUrl)) {
    throw new Error('Alamat SUPABASE_URL daripada pelayan tidak sah.');
  }

  resolvedEnv = Object.freeze({
    SUPABASE_URL: supabaseUrl,
    SUPABASE_ANON_KEY: String(payload.SUPABASE_ANON_KEY).trim(),
    SUPABASE_SCHEMA: String(payload.SUPABASE_SCHEMA).trim(),
    TURNSTILE_SITE_KEY: String(payload.TURNSTILE_SITE_KEY).trim(),
    TURNSTILE_ENABLED: payload.TURNSTILE_ENABLED !== false,
    DASHBOARD_TITLE: BASE_CONFIG.DASHBOARD_TITLE,
    IDB: IDB_CONFIG,
    REALTIME: REALTIME_CONFIG
  });

  return resolvedEnv;
}

export function getEnvReady() {
  if (!envPromise) {
    envPromise = loadRuntimeConfig().catch((err) => {
      envPromise = null;
      throw err;
    });
    envPromise.catch(() => {});
  }
  return envPromise;
}

export const envReady = getEnvReady();

export function getEnv() {
  return resolvedEnv;
}

export async function getSupabase() {
  if (supabaseClientInstance) {
    return supabaseClientInstance;
  }

  const env = await getEnvReady();
  if (supabaseClientInstance) {
    return supabaseClientInstance;
  }

  supabaseClientInstance = createClient(
    env.SUPABASE_URL,
    env.SUPABASE_ANON_KEY,
    {
      db: {
        schema: env.SUPABASE_SCHEMA || 'delima_data'
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    }
  );

  return supabaseClientInstance;
}