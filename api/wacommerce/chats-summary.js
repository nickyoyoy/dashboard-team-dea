export default async function handler(req, res) {
  try {
    const apiKey = process.env.VITE_CRM_API_KEY || process.env.CRM_API_KEY;

    if (!apiKey) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({
          ok: false,
          error: 'VITE_CRM_API_KEY environment variable is not configured',
        })
      );
    }

    const targetUrl = 'https://dashboard.wacommerce.id/api/public/v1/chats';
    const fetchRes = await fetch(targetUrl, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    });

    if (!fetchRes.ok) {
      res.statusCode = fetchRes.status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: `Upstream HTTP ${fetchRes.status}` }));
    }

    const json = await fetchRes.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    const byDate = {};
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || !c.updatedAt) continue;
      const ms = typeof c.updatedAt === 'number' ? c.updatedAt : Date.parse(c.updatedAt);
      if (isNaN(ms)) continue;
      const dStr = new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10);
      let entry = byDate[dStr];
      if (!entry) {
        entry = {
          total: 0,
          leadBaru: 0,
          hotLead: 0,
          waitingPayment: 0,
          paid: 0,
          afterSales: 0,
          repeatTag: 0,
          failed: 0,
        };
        byDate[dStr] = entry;
      }
      entry.total++;
      const st = String(c.status || '').toUpperCase().trim();
      if (st.includes('PAID')) {
        entry.paid++;
      } else if (st === 'AFTER_SALES') {
        entry.afterSales++;
      } else if (st === 'REPEAT_BUYER' || st === 'SC_MEMBER_ACTIVE') {
        entry.repeatTag++;
      } else if (
        st === 'WAITING_PAYMENT' ||
        st === 'WAITING PAYMENT' ||
        st === 'WAITING PATMENY' ||
        st === 'WAITING_CONFIRMATION' ||
        st === 'CHECKOUT' ||
        st === 'ORDER' ||
        st === 'ORDER_IN_PROGRESS' ||
        st === 'SHIPPING_REVIEW'
      ) {
        entry.waitingPayment++;
      } else if (st === 'HOT_LEAD') {
        entry.hotLead++;
      } else if (st === 'FAILED' || st === 'SEND_FAILED') {
        entry.failed++;
      } else {
        entry.leadBaru++;
      }
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');
    return res.end(
      JSON.stringify({
        ok: true,
        totalAllTime: list.length,
        byDate,
      })
    );
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Failed to fetch chats summary from WACOMMERCE',
      })
    );
  }
}
