export async function onRequest(context) {
    const { request, env } = context;
    const incomingUrl = new URL(request.url);

    const allowedOrigin = incomingUrl.origin;
    const requestOrigin = request.headers.get('Origin');

    if (requestOrigin && requestOrigin !== allowedOrigin) {
        return new Response(JSON.stringify({
            success: false,
            error: 'Asal permintaan (Origin) tidak dibenarkan.'
        }), {
            status: 403,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store'
            }
        });
    }

    if (request.method === 'OPTIONS') {
        return new Response(null, {
            status: 204,
            headers: {
                'Access-Control-Allow-Origin': allowedOrigin,
                'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, Prefer, Range, x-client-info, x-supabase-api-version, Accept-Profile, Content-Profile',
                'Access-Control-Max-Age': '86400',
                'Vary': 'Origin',
                'Cache-Control': 'no-store'
            }
        });
    }

    const supabaseUrl = env.SUPABASE_URL ? String(env.SUPABASE_URL).trim() : '';
    const supabaseAnonKey = env.SUPABASE_ANON_KEY ? String(env.SUPABASE_ANON_KEY).trim() : '';
    const supabaseSchema = (env.SUPABASE_SCHEMA && String(env.SUPABASE_SCHEMA).trim())
        ? String(env.SUPABASE_SCHEMA).trim()
        : 'delima_data';

    if (!supabaseUrl || !supabaseAnonKey) {
        return new Response(JSON.stringify({
            success: false,
            error: 'Konfigurasi Pelayan Tidak Lengkap: Sila tetapkan SUPABASE_URL dan SUPABASE_ANON_KEY dalam pembolehubah persekitaran Cloudflare Pages.'
        }), {
            status: 500,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store'
            }
        });
    }

    try {
        const targetPath = incomingUrl.pathname.replace(/^\/api/, '');
        const normalizedPath = targetPath.replace(/\/+$/, '').toLowerCase();
        const isWebSocket = request.headers.get('Upgrade')?.toLowerCase() === 'websocket';
        const isWebSocketPath = normalizedPath === '/realtime/v1/websocket';
        const allowedReadPaths = [
            '/rest/v1/delima_data_sekolah',
            '/rest/v1/smpid_sekolah_data'
        ];
        const isAllowedReadPath = allowedReadPaths.includes(normalizedPath);

        if (!isWebSocketPath && !isAllowedReadPath) {
            return new Response(JSON.stringify({
                success: false,
                error: 'Akses ke titik tamat ini tidak dibenarkan melalui proksi awam.'
            }), {
                status: 403,
                headers: {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store',
                    'Access-Control-Allow-Origin': allowedOrigin,
                    'Vary': 'Origin'
                }
            });
        }

        if (isWebSocketPath && !isWebSocket) {
            return new Response(JSON.stringify({
                success: false,
                error: 'Sambungan WebSocket diperlukan untuk titik tamat Realtime.'
            }), {
                status: 426,
                headers: {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store',
                    'Access-Control-Allow-Origin': allowedOrigin,
                    'Vary': 'Origin'
                }
            });
        }

        if (isAllowedReadPath && request.method !== 'GET' && request.method !== 'HEAD') {
            return new Response(JSON.stringify({
                success: false,
                error: 'Kaedah HTTP tidak dibenarkan. Hanya bacaan GET dan HEAD disokong.'
            }), {
                status: 405,
                headers: {
                    'Content-Type': 'application/json',
                    'Allow': 'GET, HEAD, OPTIONS',
                    'Cache-Control': 'no-store',
                    'Access-Control-Allow-Origin': allowedOrigin,
                    'Vary': 'Origin'
                }
            });
        }

        const cleanBaseUrl = supabaseUrl.replace(/\/+$/, '');
        const targetUrl = new URL(`${cleanBaseUrl}${targetPath}${incomingUrl.search}`);

        if (targetUrl.searchParams.has('apikey') || isWebSocketPath) {
            targetUrl.searchParams.set('apikey', supabaseAnonKey);
        }

        const forwardHeaders = new Headers(request.headers);
        forwardHeaders.set('apikey', supabaseAnonKey);
        forwardHeaders.set('Authorization', `Bearer ${supabaseAnonKey}`);
        forwardHeaders.set('Accept-Profile', supabaseSchema);
        forwardHeaders.set('Content-Profile', supabaseSchema);
        forwardHeaders.delete('host');

        const upstreamResponse = await fetch(targetUrl.toString(), {
            method: request.method,
            headers: forwardHeaders,
            redirect: 'follow'
        });

        if (isWebSocket || upstreamResponse.status === 101) {
            return upstreamResponse;
        }

        const responseHeaders = new Headers(upstreamResponse.headers);
        responseHeaders.delete('Access-Control-Allow-Credentials');
        responseHeaders.set('Access-Control-Allow-Origin', allowedOrigin);
        responseHeaders.set('Vary', 'Origin');

        return new Response(upstreamResponse.body, {
            status: upstreamResponse.status,
            statusText: upstreamResponse.statusText,
            headers: responseHeaders
        });

    } catch (error) {
        return new Response(JSON.stringify({
            success: false,
            error: "Ralat Komunikasi Proksi Pelayan Pinggir",
            message: error.message
        }), {
            status: 502,
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store'
            }
        });
    }
}