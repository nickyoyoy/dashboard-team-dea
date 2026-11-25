/**
 * Sends a WhatsApp message via WACommerce Public API (POST /api/public/v1/messages).
 * Requires API key with `messages:write` scope.
 * Returns a structured `needsScope: true` flag if the key is currently read-only.
 */

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
  }

  try {
    const apiKey = process.env.VITE_CRM_API_KEY || process.env.CRM_API_KEY;
    if (!apiKey) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({ ok: false, error: 'VITE_CRM_API_KEY is not configured' })
      );
    }

    let payload = req.body;
    if (!payload) {
      const chunks = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      payload = raw ? JSON.parse(raw) : {};
    } else if (typeof payload === 'string') {
      payload = JSON.parse(payload);
    }

    const waId = String(payload.waId || payload.phoneNumber || '').replace(/[^0-9]/g, '');
    const bodyText = String(payload.body || payload.message || '').trim();

    if (!waId || !bodyText) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({ ok: false, error: 'Nomor WA (waId) dan isi pesan wajib diisi.' })
      );
    }

    const fetchRes = await fetch('https://dashboard.wacommerce.id/api/public/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        waId,
        phoneNumber: waId,
        body: bodyText,
        message: bodyText,
      }),
    });

    const text = await fetchRes.text();
    let parsed = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }

    if (fetchRes.status === 403 && parsed?.error === 'insufficient_scope') {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({
          ok: false,
          needsScope: true,
          required: parsed.required || 'messages:write',
          error:
            'API Key WACommerce saat ini masih read-only (belum memiliki izin messages:write). Aktifkan scope messages:write di pengaturan API Key WACommerce agar pesan bisa langsung terkirim dari Dashboard.',
        })
      );
    }

    res.statusCode = fetchRes.status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify(parsed));
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Gagal mengirim pesan ke WACommerce',
      })
    );
  }
}
