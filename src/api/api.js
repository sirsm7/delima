let supabaseClientInstance = null;

async function getSupabaseClient() {
    if (supabaseClientInstance) {
        return supabaseClientInstance;
    }

    if (window.ENV_READY && typeof window.ENV_READY.then === 'function') {
        await window.ENV_READY;
    }

    const envCfg = window.__ENV || window.APP_CONFIG || {};
    const targetSchema = envCfg.SUPABASE_SCHEMA || 'delima_data';

    supabaseClientInstance = supabase.createClient(
        envCfg.SUPABASE_URL,
        envCfg.SUPABASE_ANON_KEY,
        {
            db: {
                schema: targetSchema
            },
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        }
    );

    window.supabaseClient = supabaseClientInstance;
    API.client = supabaseClientInstance;
    return supabaseClientInstance;
}

const API = {
    client: null,
    getClient: getSupabaseClient,

    async fetchDashboardData(forceRefresh = false) {
        const envCfg = window.__ENV || window.APP_CONFIG || {};
        const storeName = (envCfg.IDB && envCfg.IDB.STORES)
            ? envCfg.IDB.STORES.DASHBOARD_CACHE
            : 'dashboard_cache';
        const cacheKey = 'main_dashboard_data';

        if (!forceRefresh && window.IDBCache) {
            try {
                const cachedData = await window.IDBCache.get(storeName, cacheKey);
                if (cachedData) {
                    this.revalidateDashboardData(storeName, cacheKey);
                    return cachedData;
                }
            } catch (cacheErr) {
            }
        }

        return await this.fetchFreshDashboardData(storeName, cacheKey);
    },

    async fetchFreshDashboardData(storeName, cacheKey) {
        try {
            const client = await this.getClient();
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

            const daerahMap = {};
            if (smpidRes.data) {
                smpidRes.data.forEach(item => {
                    if (item.kod_sekolah) {
                        daerahMap[item.kod_sekolah] = item.daerah;
                    }
                });
            }

            const result = {
                success: true,
                timestamp: new Date().toISOString(),
                overall: {
                    jumlah_akaun: 0, jumlah_aktif: 0, jumlah_tidak_aktif: 0, jumlah_belum_login: 0,
                    murid_keseluruhan: 0, murid_aktif: 0, murid_tidak_aktif: 0, murid_belum_login: 0,
                    guru_keseluruhan: 0, guru_aktif: 0, guru_tidak_aktif: 0, guru_belum_login: 0,
                    sekolah_keseluruhan: 0, sekolah_aktif: 0, sekolah_tidak_aktif: 0, sekolah_belum_login: 0
                },
                schools: delimaRes.data.map(school => {
                    const rawDaerah = daerahMap[school.kod_sekolah];
                    return {
                        ...school,
                        daerah: (rawDaerah && rawDaerah.trim() !== '')
                            ? rawDaerah.trim().toUpperCase()
                            : 'TIADA MAKLUMAT DAERAH'
                    };
                })
            };

            const metrikTeras = [
                'jumlah_akaun', 'jumlah_aktif', 'jumlah_tidak_aktif', 'jumlah_belum_login',
                'murid_keseluruhan', 'murid_aktif', 'murid_tidak_aktif', 'murid_belum_login',
                'guru_keseluruhan', 'guru_aktif', 'guru_tidak_aktif', 'guru_belum_login',
                'sekolah_keseluruhan', 'sekolah_aktif', 'sekolah_tidak_aktif', 'sekolah_belum_login'
            ];

            result.schools.forEach(school => {
                metrikTeras.forEach(key => {
                    result.overall[key] += (school[key] || 0);
                });
            });

            if (window.IDBCache && storeName && cacheKey) {
                await window.IDBCache.set(storeName, cacheKey, result);
            }

            return result;

        } catch (err) {
            if (window.IDBCache && storeName && cacheKey) {
                const fallbackData = await window.IDBCache.get(storeName, cacheKey);
                if (fallbackData) {
                    return fallbackData;
                }
            }

            return { success: false, message: err.message };
        }
    },

    async revalidateDashboardData(storeName, cacheKey) {
        try {
            const freshData = await this.fetchFreshDashboardData(storeName, cacheKey);
            if (freshData && freshData.success && typeof window.dispatchEvent === 'function') {
                window.dispatchEvent(new CustomEvent('delima:dashboard-revalidated', {
                    detail: freshData
                }));
            }
        } catch (e) {
        }
    },

    async postLookup(payload) {
        try {
            const response = await fetch('/api/lookup', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json'
                },
                body: JSON.stringify(payload)
            });

            let data = null;
            try {
                data = await response.json();
            } catch (parseErr) {
                return {
                    success: false,
                    message: 'Respons pelayan carian tidak sah.'
                };
            }

            if (!response.ok || !data || data.success !== true) {
                return {
                    success: false,
                    code: data && data.code ? data.code : '',
                    message: (data && (data.message || data.error))
                        ? String(data.message || data.error)
                        : 'Gagal memproses permintaan carian.'
                };
            }

            return data;
        } catch (err) {
            return { success: false, message: err.message };
        }
    },

    async searchUsers(kodSekolah, searchQuery, turnstileToken = '') {
        return await this.postLookup({
            action: 'search_school',
            kodSekolah: kodSekolah,
            query: searchQuery,
            turnstileToken: turnstileToken
        });
    },

    async searchUsersGlobal(searchQuery, turnstileToken = '') {
        return await this.postLookup({
            action: 'search_global',
            query: searchQuery,
            turnstileToken: turnstileToken
        });
    },

    async exportSchoolUsers(kodSekolah, forceRefresh = false, turnstileToken = '') {
        const envCfg = window.__ENV || window.APP_CONFIG || {};
        const storeName = (envCfg.IDB && envCfg.IDB.STORES)
            ? envCfg.IDB.STORES.SCHOOL_USERS
            : 'school_users_cache';

        if (!forceRefresh && window.IDBCache) {
            const cached = await window.IDBCache.get(storeName, kodSekolah);
            if (cached) return cached;
        }

        const lookupResult = await this.postLookup({
            action: 'export_school',
            kodSekolah: kodSekolah,
            turnstileToken: turnstileToken
        });

        if (lookupResult && lookupResult.success) {
            if (window.IDBCache) {
                await window.IDBCache.set(storeName, kodSekolah, lookupResult);
            }
            return lookupResult;
        }

        if (window.IDBCache) {
            const fallback = await window.IDBCache.get(storeName, kodSekolah);
            if (fallback) return fallback;
        }

        return lookupResult;
    }
};

window.API = API;