export async function onRequestOptions(context) {
    const incomingUrl = new URL(context.request.url);
    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': incomingUrl.origin,
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400',
            'Cache-Control': 'no-store'
        }
    });
}

export async function onRequestGet(context) {
    const { request, env } = context;
    const incomingUrl = new URL(request.url);

    const hasUpstreamUrl = Boolean(env.SUPABASE_URL && String(env.SUPABASE_URL).trim());
    const hasAnonKey = Boolean(env.SUPABASE_ANON_KEY && String(env.SUPABASE_ANON_KEY).trim());
    const turnstileSiteKey = env.TURNSTILE_SITE_KEY ? String(env.TURNSTILE_SITE_KEY).trim() : '';

    if (!hasUpstreamUrl || !hasAnonKey || !turnstileSiteKey) {
        const missingVars = [];
        if (!hasUpstreamUrl) missingVars.push('SUPABASE_URL');
        if (!hasAnonKey) missingVars.push('SUPABASE_ANON_KEY');
        if (!turnstileSiteKey) missingVars.push('TURNSTILE_SITE_KEY');

        return new Response(JSON.stringify({
            success: false,
            error: 'Konfigurasi Pelayan Tidak Lengkap',
            missing: missingVars
        }), {
            status: 500,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store, no-cache, must-revalidate'
            }
        });
    }

    const supabaseSchema = (env.SUPABASE_SCHEMA && String(env.SUPABASE_SCHEMA).trim())
        ? String(env.SUPABASE_SCHEMA).trim()
        : 'delima_data';

    const payload = {
        success: true,
        SUPABASE_URL: `${incomingUrl.origin}/api`,
        SUPABASE_ANON_KEY: 'cloudflare-proxy-managed',
        SUPABASE_SCHEMA: supabaseSchema,
        TURNSTILE_SITE_KEY: turnstileSiteKey,
        TURNSTILE_ENABLED: true
    };

    return new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate'
        }
    });
}