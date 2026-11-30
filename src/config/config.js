const BASE_CONFIG = {
    SUPABASE_URL: `${window.location.origin}/api`,
    SUPABASE_ANON_KEY: "cloudflare-proxy-managed",
    SUPABASE_SCHEMA: "delima_data",
    DASHBOARD_TITLE: "Dashboard ID DELIMa Jabatan Pendidikan Negeri",
    TURNSTILE_SITE_KEY: "",
    TURNSTILE_ENABLED: true,
    IDB: {
        DB_NAME: "delima_hybrid_db",
        DB_VERSION: 2,
        STORES: {
            DASHBOARD_CACHE: "dashboard_cache",
            SCHOOL_USERS: "school_users_cache"
        },
        DEFAULT_TTL_MS: 15 * 60 * 1000
    },
    REALTIME: {
        PRESENCE_CHANNEL: "dashboard-viewers",
        TABLE_WATCH_SEKOLAH: "delima_data_sekolah"
    }
};

Object.freeze(BASE_CONFIG);
Object.freeze(BASE_CONFIG.IDB);
Object.freeze(BASE_CONFIG.IDB.STORES);
Object.freeze(BASE_CONFIG.REALTIME);

window.__ENV = BASE_CONFIG;
window.APP_CONFIG = BASE_CONFIG;

async function loadRuntimeConfig() {
    const response = await fetch("/api/config", {
        method: "GET",
        cache: "no-store",
        headers: {
            "Accept": "application/json"
        }
    });

    let payload = null;
    try {
        payload = await response.json();
    } catch (parseErr) {
        throw new Error("Respons konfigurasi pelayan /api/config tidak sah.");
    }

    if (!response.ok || !payload || payload.success !== true) {
        const errDetail = (payload && (payload.error || payload.message))
            ? String(payload.error || payload.message)
            : "Gagal memuat konfigurasi persekitaran daripada pelayan.";
        throw new Error(errDetail);
    }

    if (!payload.SUPABASE_URL || !payload.SUPABASE_ANON_KEY || !payload.SUPABASE_SCHEMA || !payload.TURNSTILE_SITE_KEY) {
        throw new Error("Konfigurasi pelayan tidak lengkap: kunci wajib tiada.");
    }

    const resolvedEnv = {
        SUPABASE_URL: String(payload.SUPABASE_URL).trim(),
        SUPABASE_ANON_KEY: String(payload.SUPABASE_ANON_KEY).trim(),
        SUPABASE_SCHEMA: String(payload.SUPABASE_SCHEMA).trim(),
        TURNSTILE_SITE_KEY: String(payload.TURNSTILE_SITE_KEY).trim(),
        TURNSTILE_ENABLED: payload.TURNSTILE_ENABLED !== false,
        DASHBOARD_TITLE: BASE_CONFIG.DASHBOARD_TITLE,
        IDB: BASE_CONFIG.IDB,
        REALTIME: BASE_CONFIG.REALTIME
    };

    Object.freeze(resolvedEnv);
    window.__ENV = resolvedEnv;
    window.APP_CONFIG = resolvedEnv;
    return resolvedEnv;
}

window.ENV_READY = loadRuntimeConfig();