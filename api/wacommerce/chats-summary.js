const DEFAULT_WAHA_URL =
  'http://my-first-project-wahatri-hio63t-b2eea6-103-253-245-232.sslip.io';
const DEFAULT_WAHA_KEY = 'scentplus_waha_tri_2026';

function normalizePhone(raw) {
  let d = String(raw || '')
    .split('@')[0]
    .replace(/[^0-9]/g, '');
  if (d.length < 8) return '';
  if (d.startsWith('6208')) d = '628' + d.slice(4);
  else if (d.startsWith('08')) d = '628' + d.slice(2);
  else if (d.startsWith('8')) d = '62' + d;
  return d;
}

async function fetchWahaChatsSafe() {
  const baseUrl = (
    process.env.VITE_WAHA_URL ||
    process.env.WAHA_URL ||
    DEFAULT_WAHA_URL
  ).replace(/\/$/, '');
  const apiKey =
    process.env.VITE_WAHA_API_KEY ||
    process.env.WAHA_API_KEY ||
    DEFAULT_WAHA_KEY;

  const headers = { 'X-Api-Key': apiKey, Accept: 'application/json' };
  const chats = [];
  let status = 'OFFLINE';

  const fetchPage = async (offset) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const r = await fetch(
        `${baseUrl}/api/default/chats/overview?limit=100&offset=${offset}`,
        { headers, signal: controller.signal }
      );
      if (r.status === 422) return { status: 'FAILED', arr: [] };
      if (!r.ok) return { status: 'OFFLINE', arr: [] };
      const arr = await r.json();
      return { status: 'WORKING', arr: Array.isArray(arr) ? arr : [] };
    } finally {
      clearTimeout(timer);
    }
  };

  const pushChats = (arr) => {
    for (const c of arr) {
      if (!c || !c.id) continue;
      const idStr = String(c.id);
      if (idStr.includes('status@broadcast') || idStr.endsWith('@g.us')) continue;
      const phone = normalizePhone(idStr);
      if (!phone) continue;
      const rawTs =
        c.lastMessage?.timestamp ||
        c._chat?.conversationTimestamp ||
        c.conversationTimestamp ||
        c.timestamp ||
        0;
      const ms = rawTs > 1e12 ? rawTs : rawTs * 1000;
      if (!ms) continue;
      chats.push({ phone, ms });
    }
  };

  try {
    // Check first page; if WORKING & full, fetch remaining pages concurrently
    const first = await fetchPage(0);
    status = first.status;
    if (first.status === 'WORKING') {
      pushChats(first.arr);
      if (first.arr.length === 100) {
        const rest = await Promise.all(
          [100, 200, 300, 400, 500].map((off) => fetchPage(off).catch(() => ({ arr: [] })))
        );
        for (const p of rest) pushChats(p.arr);
      }
    }
  } catch {
    if (status !== 'WORKING') status = 'OFFLINE';
  }

  return { status, chats };
}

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
    const [fetchRes, wahaResult] = await Promise.all([
      fetch(targetUrl, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: 'application/json',
        },
      }),
      fetchWahaChatsSafe(),
    ]);

    if (!fetchRes.ok) {
      res.statusCode = fetchRes.status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: `Upstream HTTP ${fetchRes.status}` }));
    }

    const json = await fetchRes.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    const byDate = {};
    const seenPhonesByDate = new Map();

    const getOrCreateEntry = (dStr) => {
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
          wahaLeads: 0,
          wacLeads: 0,
          overlapCount: 0,
        };
        byDate[dStr] = entry;
      }
      if (!seenPhonesByDate.has(dStr)) {
        seenPhonesByDate.set(dStr, new Set());
      }
      return entry;
    };

    // 1. Add WA Tri (WAHA) unique personal chats per day (1 lead = 1 unique number chatting that day)
    for (let i = 0; i < wahaResult.chats.length; i++) {
      const wc = wahaResult.chats[i];
      const dStr = new Date(wc.ms + 7 * 3600 * 1000).toISOString().slice(0, 10);
      const entry = getOrCreateEntry(dStr);
      const seen = seenPhonesByDate.get(dStr);
      if (!seen.has(wc.phone)) {
        seen.add(wc.phone);
        entry.wahaLeads++;
        entry.total++;
      }
    }

    // 2. Merge WA Commerce chats with strict deduplication by (phone, date)
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c || !c.updatedAt) continue;
      const ms = typeof c.updatedAt === 'number' ? c.updatedAt : Date.parse(c.updatedAt);
      if (isNaN(ms)) continue;
      const dStr = new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10);
      const entry = getOrCreateEntry(dStr);
      const seen = seenPhonesByDate.get(dStr);
      const phone = normalizePhone(c.waId || c.phone || c.id || '');

      entry.wacLeads++;
      if (phone && seen.has(phone)) {
        entry.overlapCount++;
      } else {
        if (phone) seen.add(phone);
        entry.total++;
      }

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
        wahaStatus: wahaResult.status,
        wahaTotalChats: wahaResult.chats.length,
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
