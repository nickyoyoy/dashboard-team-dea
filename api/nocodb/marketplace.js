/**
 * Vercel Serverless API Proxy for NocoDB Master Customer Database (252K+ rows)
 * Supports server-side pagination, sorting, and multi-field filtering so the
 * browser only ever downloads 25-100 rows per request.
 */

function sanitizeWhereVal(val) {
  return String(val || '')
    .replace(/[(),~]/g, ' ')
    .trim();
}

function buildNocoWhere(params) {
  const clauses = [];

  const tahun = (params.get('tahun') || '').trim();
  if (tahun && tahun !== 'all') {
    if (tahun === 'loyal') {
      // Multi-year loyal customers (bought in 2+ distinct years, e.g. "2023, 2024" or "2024, 2025")
      clauses.push(`(Tahun Aktif,like,%,%)`);
    } else if (tahun === '2026') {
      clauses.push(`(Tahun Aktif,like,%2026%)`);
    } else if (tahun === '2025') {
      clauses.push(`(Tahun Aktif,like,%2025%)`);
    } else if (tahun === '2025_only') {
      clauses.push(`(Tahun Aktif,eq,2025)`);
    } else if (tahun === '2024_only') {
      clauses.push(`(Tahun Aktif,eq,2024)`);
    } else if (tahun === '2023') {
      clauses.push(`(Tahun Aktif,like,%2023%)`);
    } else if (tahun === '2022') {
      clauses.push(`(Tahun Aktif,like,%2022%)`);
    } else if (tahun === '2023_only') {
      clauses.push(`(Tahun Aktif,eq,2023)`);
    } else if (tahun === '2022_only') {
      clauses.push(`(Tahun Aktif,eq,2022)`);
    }
  }

  const tier = (params.get('tier') || '').trim();
  if (tier && tier !== 'all') {
    if (tier === 'top') {
      clauses.push(`(Total Belanja Rp,ge,5000000)`);
    } else if (tier === 'high') {
      clauses.push(`(Total Belanja Rp,ge,3000000)`);
      clauses.push(`(Total Belanja Rp,lt,5000000)`);
    } else if (tier === 'mid') {
      clauses.push(`(Total Belanja Rp,ge,1000000)`);
      clauses.push(`(Total Belanja Rp,lt,3000000)`);
    } else if (tier === 'repeat') {
      clauses.push(`(Total Order,ge,2)`);
    } else if (tier === 'regular') {
      clauses.push(`(Total Belanja Rp,gt,0)`);
      clauses.push(`(Total Belanja Rp,lt,1000000)`);
    }
  }

  const rawMarketplace = (params.get('marketplace') || '').trim();
  const marketplace = sanitizeWhereVal(rawMarketplace);
  if (marketplace && marketplace !== 'all') {
    if (rawMarketplace.toLowerCase().includes('unpaid')) {
      clauses.push(`(Sumber Marketplace,like,%Unpaid%)`);
    } else {
      clauses.push(`(Sumber Marketplace,like,%${marketplace}%)`);
    }
  }

  const provinsi = sanitizeWhereVal(params.get('provinsi'));
  if (provinsi && provinsi !== 'all') {
    clauses.push(`(Provinsi,eq,${provinsi})`);
  }

  const varian = sanitizeWhereVal(params.get('varian'));
  if (varian && varian !== 'all') {
    clauses.push(`(Produk Favorit,like,%${varian}%)`);
  }

  const q = sanitizeWhereVal(params.get('q'));
  if (q) {
    // If numeric-ish, prioritize phone search; otherwise search name OR phone
    const isPhoneLike = /^[0-9+\s-]{4,}$/.test(q);
    if (isPhoneLike) {
      let digits = q.replace(/[^0-9]/g, '');
      if (digits.startsWith('08')) digits = '628' + digits.slice(2);
      clauses.push(`(Kontak WhatsApp,like,%${digits}%)`);
    } else {
      clauses.push(`((Nama Customer,like,%${q}%)~or(Kontak WhatsApp,like,%${q}%))`);
    }
  }

  return clauses.join('~and');
}

export default async function handler(req, res) {
  try {
    const baseUrl = (
      process.env.VITE_NOCODB_URL ||
      process.env.NOCODB_URL ||
      'http://my-first-project-nocodb-084edc-103-253-245-232.sslip.io'
    ).replace(/\/$/, '');

    const token =
      process.env.VITE_NOCODB_TOKEN ||
      process.env.NOCODB_TOKEN ||
      'nc_pat_aI5rrbVnPOqSc4zfvcU3zbuguSHzMyDklYB0WM94';

    const tableId =
      process.env.VITE_NOCODB_MARKETPLACE_TABLE_ID ||
      process.env.NOCODB_MARKETPLACE_TABLE_ID ||
      'ma8elfbmdrdk1nd';

    const urlObj = new URL(req.url, 'http://localhost');
    const params = urlObj.searchParams;

    const rawLimit = parseInt(params.get('limit') || '25', 10);
    const limit = Math.min(Math.max(isNaN(rawLimit) ? 25 : rawLimit, 1), 200);
    const rawOffset = parseInt(params.get('offset') || '0', 10);
    const offset = Math.max(isNaN(rawOffset) ? 0 : rawOffset, 0);

    const allowedSorts = new Set([
      '-Total Belanja Rp',
      'Total Belanja Rp',
      '-Total Order',
      '-Terakhir Belanja',
      'Terakhir Belanja',
      'Nama Customer',
    ]);
    const requestedSort = params.get('sort') || '-Total Belanja Rp';
    const sort = allowedSorts.has(requestedSort) ? requestedSort : '-Total Belanja Rp';

    const where = buildNocoWhere(params);

    const nocoParams = new URLSearchParams();
    nocoParams.set('limit', String(limit));
    nocoParams.set('offset', String(offset));
    nocoParams.set('sort', sort);
    if (where) {
      nocoParams.set('where', where);
    }

    const targetUrl = `${baseUrl}/api/v2/tables/${tableId}/records?${nocoParams.toString()}`;
    const fetchRes = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'xc-token': token,
        Accept: 'application/json',
      },
    });

    const data = await fetchRes.text();
    res.statusCode = fetchRes.status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(data);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Failed to query NocoDB Master Database',
      })
    );
  }
}
