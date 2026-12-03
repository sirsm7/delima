function jsonResponse(payload, status = 200, origin = '') {
    const headers = {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate'
    };

    if (origin) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Vary'] = 'Origin';
    }

    return new Response(JSON.stringify(payload), {
        status: status,
        headers: headers
    });
}

export async function onRequestOptions(context) {
    const incomingUrl = new URL(context.request.url);
    const allowedOrigin = incomingUrl.origin;
    const requestOrigin = context.request.headers.get('Origin');

    if (requestOrigin && requestOrigin !== allowedOrigin) {
        return jsonResponse({
            success: false,
            message: 'Asal permintaan (Origin) tidak dibenarkan.'
        }, 403);
    }

    return new Response(null, {
        status: 204,
        headers: {
            'Access-Control-Allow-Origin': allowedOrigin,
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '86400',
            'Vary': 'Origin',
            'Cache-Control': 'no-store'
        }
    });
}

export async function onRequestPost(context) {
    const { request, env } = context;
    const incomingUrl = new URL(request.url);
    const origin = incomingUrl.origin;
    const requestOrigin = request.headers.get('Origin');

    if (requestOrigin && requestOrigin !== origin) {
        return jsonResponse({
            success: false,
            message: 'Asal permintaan (Origin) tidak dibenarkan.'
        }, 403);
    }

    const supabaseUrl = env.SUPABASE_URL ? String(env.SUPABASE_URL).trim().replace(/\/+$/, '') : '';
    const supabaseAnonKey = env.SUPABASE_ANON_KEY ? String(env.SUPABASE_ANON_KEY).trim() : '';
    const turnstileSecretKey = env.TURNSTILE_SECRET_KEY ? String(env.TURNSTILE_SECRET_KEY).trim() : '';
    const supabaseSchema = (env.SUPABASE_SCHEMA && String(env.SUPABASE_SCHEMA).trim())
        ? String(env.SUPABASE_SCHEMA).trim()
        : 'delima_data';

    if (!supabaseUrl || !supabaseAnonKey || !turnstileSecretKey) {
        return jsonResponse({
            success: false,
            message: 'Konfigurasi keselamatan pelayan pinggir tidak lengkap.'
        }, 500, origin);
    }

    let body;
    try {
        body = await request.json();
    } catch (err) {
        return jsonResponse({
            success: false,
            message: 'Format permintaan JSON tidak sah.'
        }, 400, origin);
    }

    const action = body && typeof body.action === 'string' ? body.action.trim() : '';
    const turnstileToken = body && typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';
    const rawKodSekolah = body && typeof body.kodSekolah === 'string' ? body.kodSekolah.trim().toUpperCase() : '';
    const rawQuery = body && typeof body.query === 'string' ? body.query.trim() : '';

    if (!turnstileToken) {
        return jsonResponse({
            success: false,
            code: 'TURNSTILE_REQUIRED',
            message: 'Sila lengkapkan pengesahan keselamatan Cloudflare Turnstile terlebih dahulu.'
        }, 400, origin);
    }

    let rpcName = '';
    let rpcPayload = null;

    if (action === 'search_school') {
        if (rawKodSekolah.length < 4) {
            return jsonResponse({
                success: false,
                message: 'Kod sekolah tidak sah.'
            }, 400, origin);
        }
        if (rawQuery.length < 3) {
            return jsonResponse({
                success: false,
                message: 'Sila masukkan sekurang-kurangnya 3 aksara untuk carian sekolah.'
            }, 400, origin);
        }
        rpcName = 'delima_cari_pengguna_sekolah';
        rpcPayload = {
            p_kod_sekolah: rawKodSekolah,
            p_query: rawQuery
        };
    } else if (action === 'search_global') {
        if (rawQuery.length < 5) {
            return jsonResponse({
                success: false,
                message: 'Sila masukkan sekurang-kurangnya 5 aksara untuk carian global.'
            }, 400, origin);
        }
        rpcName = 'delima_cari_pengguna_global';
        rpcPayload = {
            p_query: rawQuery
        };
    } else if (action === 'export_school') {
        if (rawKodSekolah.length < 4) {
            return jsonResponse({
                success: false,
                message: 'Kod sekolah tidak sah untuk eksport.'
            }, 400, origin);
        }
        rpcName = 'delima_eksport_pengguna_sekolah';
        rpcPayload = {
            p_kod_sekolah: rawKodSekolah
        };
    } else {
        return jsonResponse({
            success: false,
            message: 'Tindakan carian tidak dibenarkan.'
        }, 400, origin);
    }

    try {
        const formData = new URLSearchParams();
        formData.set('secret', turnstileSecretKey);
        formData.set('response', turnstileToken);

        const clientIp = request.headers.get('CF-Connecting-IP');
        if (clientIp) {
            formData.set('remoteip', clientIp);
        }

        const verifyResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: formData.toString()
        });

        const verifyResult = await verifyResponse.json();
        if (!verifyResponse.ok || !verifyResult || verifyResult.success !== true) {
            return jsonResponse({
                success: false,
                code: 'TURNSTILE_FAILED',
                message: 'Pengesahan keselamatan Turnstile gagal atau telah tamat tempoh. Sila cuba semula.'
            }, 403, origin);
        }

        const rpcUrl = `${supabaseUrl}/rest/v1/rpc/${rpcName}`;
        const rpcResponse = await fetch(rpcUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': supabaseAnonKey,
                'Authorization': `Bearer ${supabaseAnonKey}`,
                'Accept-Profile': supabaseSchema,
                'Content-Profile': supabaseSchema
            },
            body: JSON.stringify(rpcPayload)
        });

        const rpcData = await rpcResponse.json();

        if (!rpcResponse.ok) {
            const errMsg = (rpcData && (rpcData.message || rpcData.error))
                ? String(rpcData.message || rpcData.error)
                : 'Ralat melaksanakan pertanyaan pada pangkalan data Supabase.';
            return jsonResponse({
                success: false,
                message: errMsg
            }, rpcResponse.status >= 400 && rpcResponse.status < 500 ? rpcResponse.status : 502, origin);
        }

        const rows = Array.isArray(rpcData) ? rpcData : [];
        const results = rows.map((item) => {
            const mapped = {
                nama: item.nama_penuh,
                emel: item.emel,
                kategori: item.kategori,
                status: item.status
            };
            if (action === 'search_global') {
                mapped.kod_sekolah = item.kod_sekolah;
            }
            return mapped;
        });

        return jsonResponse({
            success: true,
            count: results.length,
            results: results
        }, 200, origin);

    } catch (error) {
        return jsonResponse({
            success: false,
            message: 'Ralat komunikasi pelayan pinggir semasa pengesahan carian.'
        }, 502, origin);
    }
}