/**
 * WAHA Send Text Message Proxy for Tri's WhatsApp Business
 * POST /api/waha/send  { waId, chatId?, text }
 */

const DEFAULT_WAHA_URL =
  'http://my-first-project-wahatri-hio63t-b2eea6-103-253-245-232.sslip.io';
const DEFAULT_WAHA_KEY = 'scentplus_waha_tri_2026';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
  }

  try {
    const baseUrl = (
      process.env.VITE_WAHA_URL ||
      process.env.WAHA_URL ||
      DEFAULT_WAHA_URL
    ).replace(/\/$/, '');
    const apiKey =
      process.env.VITE_WAHA_API_KEY ||
      process.env.WAHA_API_KEY ||
      DEFAULT_WAHA_KEY;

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

    const waId = String(payload.waId || '').replace(/[^0-9]/g, '');
    const chatId = payload.chatId || (waId ? `${waId}@c.us` : '');
    const text = String(payload.text || payload.body || '').trim();

    if (!chatId || !text) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({ ok: false, error: 'Nomor WA dan isi pesan wajib diisi.' })
      );
    }

    const sendRes = await fetch(`${baseUrl}/api/sendText`, {
      method: 'POST',
      headers: {
        'X-Api-Key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        session: 'default',
        chatId,
        text,
      }),
    });

    const rawText = await sendRes.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { raw: rawText };
    }

    if (!sendRes.ok) {
      res.statusCode = sendRes.status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({
          ok: false,
          error:
            data?.message ||
            data?.error ||
            `WAHA gagal mengirim (HTTP ${sendRes.status}). Pastikan WA Business Tri sudah ter-scan QR.`,
        })
      );
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ ok: true, data }));
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Gagal mengirim pesan via WAHA Tri',
      })
    );
  }
}
