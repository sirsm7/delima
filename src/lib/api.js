import { getEnv, getSupabase } from './config.js';
import { IDBCache } from './idb-cache.js';

export const DASHBOARD_CACHE_KEY = 'main_dashboard_data';
export const DASHBOARD_REVALIDATED_EVENT = 'delima:dashboard-revalidated';

export const CORE_METRICS = Object.freeze([
  'jumlah_akaun',
  'jumlah_aktif',
  'jumlah_tidak_aktif',
  'jumlah_belum_login',
  'murid_keseluruhan',
  'murid_aktif',
  'murid_tidak_aktif',
  'murid_belum_login',
  'guru_keseluruhan',
  'guru_aktif',
  'guru_tidak_aktif',
  'guru_belum_login',
  'sekolah_keseluruhan',
  'sekolah_aktif',
  'sekolah_tidak_aktif',
  'sekolah_belum_login'
]);

let revalidationPromise = null;

export function getDashboardStoreName() {
  const env = getEnv();
  return env && env.IDB && env.IDB.STORES
    ? env.IDB.STORES.DASHBOARD_CACHE
    : 'dashboard_cache';
}

export function getSchoolUsersStoreName() {
  const env = getEnv();
  return env && env.IDB && env.IDB.STORES
    ? env.IDB.STORES.SCHOOL_USERS
    : 'school_users_cache';
}

function createEmptyMetrics() {
  const metrics = {};
  CORE_METRICS.forEach((key) => {
    metrics[key] = 0;
  });
  return metrics;
}

function isValidDashboardPayload(data) {
  return Boolean(data && data.success === true && Array.isArray(data.schools));
}

function isValidSchoolUsersPayload(data) {
  return Boolean(data && data.success === true && Array.isArray(data.results));
}

function normalizeSchoolCode(kodSekolah) {
  return String(kodSekolah || '').trim().toUpperCase();
}

export function recalculateOverallMetrics(schools = []) {
  const totals = createEmptyMetrics();
  if (!Array.isArray(schools)) {
    return totals;
  }

  schools.forEach((school) => {
    if (!school) return;
    CORE_METRICS.forEach((key) => {
      totals[key] += Number(school[key]) || 0;
    });
  });

  return totals;
}

export async function fetchFreshDashboardData(storeName, cacheKey) {
  const resolvedStore = storeName || getDashboardStoreName();
  const resolvedKey = cacheKey || DASHBOARD_CACHE_KEY;

  try {
    const client = await getSupabase();
    const [delimaRes, smpidRes] = await Promise.all([
      client
        .from('delima_data_sekolah')
        .select('*')
        .order('jumlah_akaun', { ascending: false }),
      client
        .from('smpid_sekolah_data')
        .select('kod_sekolah, daerah')
    ]);

    if (delimaRes.error) throw delimaRes.error;
    if (smpidRes.error) throw smpidRes.error;

    const daerahMap = new Map();
    if (Array.isArray(smpidRes.data)) {
      smpidRes.data.forEach((item) => {
        if (item && item.kod_sekolah) {
          daerahMap.set(normalizeSchoolCode(item.kod_sekolah), item.daerah);
        }
      });
    }

    const rawSchools = Array.isArray(delimaRes.data) ? delimaRes.data : [];
    const schools = rawSchools.map((school) => {
      const codeKey = normalizeSchoolCode(school.kod_sekolah);
      const rawDaerah = daerahMap.get(codeKey);
      return {
        ...school,
        daerah: rawDaerah && String(rawDaerah).trim() !== ''
          ? String(rawDaerah).trim().toUpperCase()
          : 'TIADA MAKLUMAT DAERAH'
      };
    });

    const result = {
      success: true,
      timestamp: new Date().toISOString(),
      overall: recalculateOverallMetrics(schools),
      schools
    };

    await IDBCache.set(resolvedStore, resolvedKey, result);
    return result;
  } catch (err) {
    const fallbackData = await IDBCache.get(resolvedStore, resolvedKey);
    if (isValidDashboardPayload(fallbackData)) {
      return fallbackData;
    }

    return {
      success: false,
      message: err && err.message ? String(err.message) : 'Gagal memperoleh data daripada pelayan Supabase.'
    };
  }
}

export async function revalidateDashboardData(storeName, cacheKey) {
  const resolvedStore = storeName || getDashboardStoreName();
  const resolvedKey = cacheKey || DASHBOARD_CACHE_KEY;

  if (revalidationPromise) {
    return revalidationPromise;
  }

  revalidationPromise = (async () => {
    try {
      const freshData = await fetchFreshDashboardData(resolvedStore, resolvedKey);
      if (
        isValidDashboardPayload(freshData) &&
        typeof window !== 'undefined' &&
        typeof window.dispatchEvent === 'function'
      ) {
        window.dispatchEvent(new CustomEvent(DASHBOARD_REVALIDATED_EVENT, {
          detail: freshData
        }));
      }
      return freshData;
    } catch {
      return null;
    } finally {
      revalidationPromise = null;
    }
  })();

  return revalidationPromise;
}

export async function fetchDashboardData(forceRefresh = false) {
  const storeName = getDashboardStoreName();
  const cacheKey = DASHBOARD_CACHE_KEY;

  if (!forceRefresh) {
    try {
      const cachedData = await IDBCache.get(storeName, cacheKey);
      if (isValidDashboardPayload(cachedData)) {
        void revalidateDashboardData(storeName, cacheKey);
        return cachedData;
      }
    } catch {
      return fetchFreshDashboardData(storeName, cacheKey);
    }
  }

  return fetchFreshDashboardData(storeName, cacheKey);
}

export async function postLookup(payload, signal) {
  try {
    const fetchOptions = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(payload)
    };

    if (signal) {
      fetchOptions.signal = signal;
    }

    const response = await fetch('/api/lookup', fetchOptions);

    let data = null;
    try {
      data = await response.json();
    } catch {
      return {
        success: false,
        message: 'Respons pelayan carian tidak sah.'
      };
    }

    if (!response.ok || !data || data.success !== true) {
      return {
        success: false,
        code: data && data.code ? String(data.code) : '',
        message: data && (data.message || data.error)
          ? String(data.message || data.error)
          : 'Gagal memproses permintaan carian.'
      };
    }

    return data;
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return {
        success: false,
        aborted: true,
        message: 'Permintaan carian dibatalkan.'
      };
    }

    return {
      success: false,
      message: err && err.message ? String(err.message) : 'Ralat komunikasi pelayan carian.'
    };
  }
}

export async function searchUsers(kodSekolah, searchQuery, turnstileToken = '', signal) {
  return postLookup({
    action: 'search_school',
    kodSekolah: normalizeSchoolCode(kodSekolah),
    query: String(searchQuery || '').trim(),
    turnstileToken: String(turnstileToken || '').trim()
  }, signal);
}

export async function searchUsersGlobal(searchQuery, turnstileToken = '', signal) {
  return postLookup({
    action: 'search_global',
    query: String(searchQuery || '').trim(),
    turnstileToken: String(turnstileToken || '').trim()
  }, signal);
}

export async function getCachedSchoolUsers(kodSekolah) {
  const normalizedCode = normalizeSchoolCode(kodSekolah);
  if (!normalizedCode) return null;

  const storeName = getSchoolUsersStoreName();
  const cached = await IDBCache.get(storeName, normalizedCode);
  return isValidSchoolUsersPayload(cached) ? cached : null;
}

export async function exportSchoolUsers(kodSekolah, forceRefresh = false, turnstileToken = '', signal) {
  const normalizedCode = normalizeSchoolCode(kodSekolah);
  if (!normalizedCode) {
    return {
      success: false,
      message: 'Kod sekolah tidak sah untuk eksport.'
    };
  }

  const storeName = getSchoolUsersStoreName();

  if (!forceRefresh) {
    const cached = await getCachedSchoolUsers(normalizedCode);
    if (cached) {
      return cached;
    }
  }

  const lookupResult = await postLookup({
    action: 'export_school',
    kodSekolah: normalizedCode,
    turnstileToken: String(turnstileToken || '').trim()
  }, signal);

  if (lookupResult && lookupResult.success === true && Array.isArray(lookupResult.results)) {
    await IDBCache.set(storeName, normalizedCode, lookupResult);
    return lookupResult;
  }

  if (
    lookupResult &&
    !lookupResult.aborted &&
    lookupResult.code !== 'TURNSTILE_REQUIRED' &&
    lookupResult.code !== 'TURNSTILE_FAILED'
  ) {
    const fallback = await getCachedSchoolUsers(normalizedCode);
    if (fallback) {
      return fallback;
    }
  }

  return lookupResult;
}

export const API = {
  fetchDashboardData,
  fetchFreshDashboardData,
  revalidateDashboardData,
  recalculateOverallMetrics,
  postLookup,
  searchUsers,
  searchUsersGlobal,
  getCachedSchoolUsers,
  exportSchoolUsers
};