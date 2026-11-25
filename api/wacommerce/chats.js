/**
 * Server-side paginated & filtered WACommerce Live Chats proxy.
 * Caches the 83.7K chat index briefly in memory (30s) so search, status filter,
 * and pagination respond in milliseconds without overloading upstream.
 */

let cachedChats = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 30 * 1000;

async function fetchAllChats(apiKey, forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedChats && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedChats;
  }

  const targetUrl = 'https://dashboard.wacommerce.id/api/public/v1/chats';
  const fetchRes = await fetch(targetUrl, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    },
  });

  if (!fetchRes.ok) {
    throw new Error(`Upstream WACommerce HTTP ${fetchRes.status}`);
  }

  const json = await fetchRes.json();
  const list = Array.isArray(json?.data) ? json.data : [];

  // Sort newest updatedAt first
  list.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));

  cachedChats = list;
  cacheTimestamp = now;
  return list;
}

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
    const params = urlObj.searchParams;
    const rawLimit = parseInt(params.get('limit') || '50', 10);
    const limit = Math.min(Math.max(isNaN(rawLimit) ? 50 : rawLimit, 1), 150);
    const rawOffset = parseInt(params.get('offset') || '0', 10);
    const offset = Math.max(isNaN(rawOffset) ? 0 : rawOffset, 0);
    const statusFilter = (params.get('status') || 'all').trim().toUpperCase();
    const q = (params.get('q') || '').trim().toLowerCase();
    const forceRefresh = params.get('refresh') === '1';

    const allChats = await fetchAllChats(apiKey, forceRefresh);

    // Compute quick status counts across recent/all chats
    const statusCounts = {
      ALL: allChats.length,
      UNREAD: 0,
      HOT_LEAD: 0,
      WAITING_PAYMENT: 0,
      PAID: 0,
      NEEDS_REPLY: 0,
    };

    const filtered = [];
    for (let i = 0; i < allChats.length; i++) {
      const c = allChats[i];
      if (!c) continue;
      const st = String(c.status || '').toUpperCase();
      const unread = Number(c.unreadCount) || 0;

      if (unread > 0) statusCounts.UNREAD++;
      if (st === 'HOT_LEAD') statusCounts.HOT_LEAD++;
      else if (st === 'WAITING_PAYMENT') statusCounts.WAITING_PAYMENT++;
      else if (st.includes('PAID')) statusCounts.PAID++;
      else if (st === 'NEEDS_REPLY') statusCounts.NEEDS_REPLY++;

      // Apply status filter
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'UNREAD' && unread <= 0) continue;
        else if (statusFilter === 'PAID' && !st.includes('PAID')) continue;
        else if (
          statusFilter !== 'UNREAD' &&
          statusFilter !== 'PAID' &&
          st !== statusFilter
        ) {
          continue;
        }
      }

      // Apply text search (name or waId)
      if (q) {
        const nameLow = String(c.name || '').toLowerCase();
        const waLow = String(c.waId || '').toLowerCase();
        const qDigits = q.replace(/[^0-9]/g, '');
        const normalizedQ = qDigits.startsWith('08') ? '628' + qDigits.slice(2) : qDigits;
        const matchName = nameLow.includes(q);
        const matchWa = waLow.includes(q) || (normalizedQ.length >= 4 && waLow.includes(normalizedQ));
        if (!matchName && !matchWa) continue;
      }

      filtered.push(c);
    }

    const pageSlice = filtered.slice(offset, offset + limit);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.end(
      JSON.stringify({
        ok: true,
        totalAllTime: allChats.length,
        filteredTotal: filtered.length,
        offset,
        limit,
        hasMore: offset + pageSlice.length < filtered.length,
        statusCounts,
        list: pageSlice,
      })
    );
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Failed to fetch WACommerce chats',
      })
    );
  }
}
