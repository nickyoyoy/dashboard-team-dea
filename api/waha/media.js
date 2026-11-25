/**
 * WAHA Media Binary Proxy for Tri's WhatsApp Business
 * GET /api/waha/media?path=/api/files/default/...&download=1&filename=...
 * Proxies media securely over HTTPS without exposing WAHA API key or hitting mixed-content blocks.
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
    let mediaPath = (urlObj.searchParams.get('path') || '').trim();
    const forceDownload = urlObj.searchParams.get('download') === '1';
    const filename = (urlObj.searchParams.get('filename') || '').trim();

    if (!mediaPath) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: 'Missing media path' }));
    }

    // If WAHA returned a full URL (e.g. http://localhost:3000/api/files/...), extract pathname
    if (mediaPath.startsWith('http://') || mediaPath.startsWith('https://')) {
      try {
        const parsed = new URL(mediaPath);
        mediaPath = parsed.pathname + parsed.search;
      } catch {
        // fall through
      }
    }

    // Security: only allow proxying WAHA /api/files/ paths
    if (!mediaPath.startsWith('/api/files/')) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(JSON.stringify({ ok: false, error: 'Invalid media path' }));
    }

    const upstream = await fetch(`${baseUrl}${mediaPath}`, {
      headers: {
        'X-Api-Key': apiKey,
      },
    });

    if (!upstream.ok) {
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(
        JSON.stringify({ ok: false, error: `Media tidak ditemukan (HTTP ${upstream.status})` })
      );
    }

    const contentType =
      upstream.headers.get('content-type') || 'application/octet-stream';
    const buf = Buffer.from(await upstream.arrayBuffer());

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (forceDownload) {
      const safeName = (filename || mediaPath.split('/').pop() || 'file').replace(
        /["\r\n]/g,
        ''
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName}"`
      );
    }
    return res.end(buf);
  } catch (err) {
    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Gagal memuat media WA Tri',
      })
    );
  }
}
