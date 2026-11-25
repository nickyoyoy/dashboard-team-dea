/**
 * WAHA Contact Profile Picture Proxy
 * GET /api/waha/avatar?chatId=628xxx@c.us
 * Returns the contact's WhatsApp profile photo as image bytes (or 204 if private/unavailable).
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
    const chatId = (urlObj.searchParams.get('chatId') || '').trim();
    if (!chatId) {
      res.statusCode = 400;
      return res.end();
    }

    const picRes = await fetch(
      `${baseUrl}/api/contacts/profile-picture?contactId=${encodeURIComponent(chatId)}&session=default`,
      {
        headers: {
          'X-Api-Key': apiKey,
          Accept: 'application/json',
        },
      }
    );

    if (!picRes.ok) {
      res.statusCode = 204;
      res.setHeader('Cache-Control', 'public, max-age=1800');
      return res.end();
    }

    const data = await picRes.json();
    const picUrl = data?.profilePictureURL;
    if (!picUrl) {
      res.statusCode = 204;
      res.setHeader('Cache-Control', 'public, max-age=1800');
      return res.end();
    }

    const imgRes = await fetch(picUrl);
    if (!imgRes.ok) {
      res.statusCode = 204;
      res.setHeader('Cache-Control', 'public, max-age=1800');
      return res.end();
    }

    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await imgRes.arrayBuffer());
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.end(buf);
  } catch {
    res.statusCode = 204;
    return res.end();
  }
}
