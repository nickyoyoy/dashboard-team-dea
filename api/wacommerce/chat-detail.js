/**
 * Fetches full conversation history for a single WA contact from WACommerce
 * AND enriches it with Cross-Channel Master Database lookup (NocoDB 252K).
 */

export default async function handler(req, res) {
  try {
    const apiKey = process.env.VITE_CRM_API_KEY || process.env.CRM_API_KEY;
    if (!apiKey) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({ ok: false, error: 'VITE_CRM_API_KEY is not configured' })
      );
    }

    const urlObj = new URL(req.url, 'http://localhost');
    const waId = (urlObj.searchParams.get('waId') || '').replace(/[^0-9]/g, '');

    if (!waId) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: 'Missing waId parameter' }));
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

    const waPromise = fetch(
      `https://dashboard.wacommerce.id/api/public/v1/chats/${encodeURIComponent(waId)}`,
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
      }
    );

    const nocoParams = new URLSearchParams();
    nocoParams.set('limit', '1');
    nocoParams.set('where', `(Kontak WhatsApp,eq,${waId})`);
    const nocoPromise = fetch(
      `${nocoBase}/api/v2/tables/${nocoTableId}/records?${nocoParams.toString()}`,
      {
        headers: {
          'xc-token': nocoToken,
          Accept: 'application/json',
        },
      }
    ).catch(() => null);

    const [waRes, nocoRes] = await Promise.all([waPromise, nocoPromise]);

    if (!waRes.ok) {
      res.statusCode = waRes.status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({ ok: false, error: `Upstream WACommerce HTTP ${waRes.status}` })
      );
    }

    const waJson = await waRes.json();
    let masterProfile = null;
    if (nocoRes && nocoRes.ok) {
      try {
        const nocoJson = await nocoRes.json();
        if (Array.isArray(nocoJson?.list) && nocoJson.list.length > 0) {
          masterProfile = nocoJson.list[0];
        }
      } catch {
        // Non-fatal cross-channel lookup error
      }
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(
      JSON.stringify({
        ok: true,
        data: waJson?.data || null,
        masterProfile,
      })
    );
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Failed to fetch chat detail',
      })
    );
  }
}
