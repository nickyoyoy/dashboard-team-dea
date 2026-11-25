/**
 * WAHA Chat Messages Proxy + Cross-Channel Master Database (NocoDB 252K) Lookup
 * GET /api/waha/messages?chatId=...&waId=...&limit=60
 */

const DEFAULT_WAHA_URL =
  'http://my-first-project-wahatri-hio63t-b2eea6-103-253-245-232.sslip.io';
const DEFAULT_WAHA_KEY = 'scentplus_waha_tri_2026';

export default async function handler(req, res) {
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

    const urlObj = new URL(req.url, 'http://localhost');
    const waId = (urlObj.searchParams.get('waId') || '').replace(/[^0-9]/g, '');
    const chatId =
      urlObj.searchParams.get('chatId') || (waId ? `${waId}@c.us` : '');
    const limit = Math.min(
      Math.max(parseInt(urlObj.searchParams.get('limit') || '60', 10) || 60, 1),
      100
    );

    if (!chatId) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: 'Missing chatId or waId' }));
    }

    const nocoBase = (
      process.env.VITE_NOCODB_URL ||
      process.env.NOCODB_URL ||
      'http://my-first-project-nocodb-084edc-103-253-245-232.sslip.io'
    ).replace(/\/$/, '');
    const nocoToken =
      process.env.VITE_NOCODB_TOKEN ||
      process.env.NOCODB_TOKEN ||
      'nc_pat_aI5rrbVnPOqSc4zfvcU3zbuguSHzMyDklYB0WM94';
    const nocoTableId =
      process.env.VITE_NOCODB_MARKETPLACE_TABLE_ID ||
      process.env.NOCODB_MARKETPLACE_TABLE_ID ||
      'ma8elfbmdrdk1nd';

    const wahaPromise = fetch(
      `${baseUrl}/api/default/chats/${encodeURIComponent(chatId)}/messages?limit=${limit}&downloadMedia=false`,
      {
        headers: {
          'X-Api-Key': apiKey,
          Accept: 'application/json',
        },
      }
    ).catch(() => null);

    const lookupWa = waId || chatId.split('@')[0].replace(/[^0-9]/g, '');
    let nocoPromise = Promise.resolve(null);
    if (lookupWa.length >= 10) {
      const nocoParams = new URLSearchParams();
      nocoParams.set('limit', '1');
      nocoParams.set('where', `(Kontak WhatsApp,eq,${lookupWa})`);
      nocoPromise = fetch(
        `${nocoBase}/api/v2/tables/${nocoTableId}/records?${nocoParams.toString()}`,
        {
          headers: {
            'xc-token': nocoToken,
            Accept: 'application/json',
          },
        }
      ).catch(() => null);
    }

    const [wahaRes, nocoRes] = await Promise.all([wahaPromise, nocoPromise]);

    let messages = [];
    if (wahaRes && wahaRes.ok) {
      const rawMsgs = await wahaRes.json();
      if (Array.isArray(rawMsgs)) {
        messages = rawMsgs
          .map((m) => {
            const rawTs = Number(m.timestamp) || 0;
            const ms = rawTs > 1e12 ? rawTs : rawTs * 1000;
            return {
              id: String(m.id || `${ms}-${Math.random()}`),
              direction: m.fromMe ? 'out' : 'in',
              createdAt: ms ? new Date(ms).toISOString() : '',
              timestamp: ms,
              body: String(m.body || '').trim(),
              hasMedia: Boolean(m.hasMedia),
              ack: m.ack,
            };
          })
          .sort((a, b) => a.timestamp - b.timestamp);
      }
    }

    let masterProfile = null;
    if (nocoRes && nocoRes.ok) {
      try {
        const nocoJson = await nocoRes.json();
        if (Array.isArray(nocoJson?.list) && nocoJson.list.length > 0) {
          masterProfile = nocoJson.list[0];
        }
      } catch {
        // Non-fatal
      }
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(
      JSON.stringify({
        ok: true,
        chatId,
        waId: lookupWa,
        messages,
        masterProfile,
      })
    );
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Gagal memuat riwayat pesan WA Tri',
      })
    );
  }
}
