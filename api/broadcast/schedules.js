/**
 * Broadcast Schedules CRUD API (backed by NocoDB table mjdm6r5har8wf54)
 * GET    /api/broadcast/schedules         -> list scheduled/recent broadcasts (lightweight)
 * POST   /api/broadcast/schedules         -> create new scheduled broadcast
 * DELETE /api/broadcast/schedules?id=123  -> delete/cancel a scheduled broadcast
 */

const DEFAULT_NOCODB_URL =
  'http://my-first-project-nocodb-084edc-103-253-245-232.sslip.io';
const DEFAULT_NOCODB_TOKEN = 'nc_pat_aI5rrbVnPOqSc4zfvcU3zbuguSHzMyDklYB0WM94';
const DEFAULT_SCHEDULES_TABLE_ID = 'mjdm6r5har8wf54';

function getConfig() {
  return {
    baseUrl: (
      process.env.VITE_NOCODB_URL ||
      process.env.NOCODB_URL ||
      DEFAULT_NOCODB_URL
    ).replace(/\/$/, ''),
    token:
      process.env.VITE_NOCODB_TOKEN ||
      process.env.NOCODB_TOKEN ||
      DEFAULT_NOCODB_TOKEN,
    tableId:
      process.env.NOCODB_SCHEDULES_TABLE_ID || DEFAULT_SCHEDULES_TABLE_ID,
  };
}

async function readJsonBody(req) {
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
  return payload || {};
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  try {
    const { baseUrl, token, tableId } = getConfig();
    const headers = {
      'xc-token': token,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    const recordsUrl = `${baseUrl}/api/v2/tables/${tableId}/records`;
    const urlObj = new URL(req.url, 'http://localhost');

    if (req.method === 'GET') {
      const params = new URLSearchParams();
      params.set('limit', '30');
      params.set('sort', '-Id');
      params.set(
        'fields',
        'Id,CreatedAt,CampaignName,ScheduledAt,Status,DelayMinSec,DelayMaxSec,TotalTargets,SentCount,FailedCount,HasMedia,MediaFilename,TemplateText,LastError'
      );
      const r = await fetch(`${recordsUrl}?${params.toString()}`, { headers });
      if (!r.ok) {
        const txt = await r.text();
        res.statusCode = r.status;
        return res.end(
          JSON.stringify({ ok: false, error: `NocoDB HTTP ${r.status}: ${txt.slice(0, 140)}` })
        );
      }
      const data = await r.json();
      res.statusCode = 200;
      return res.end(JSON.stringify({ ok: true, list: data.list || [] }));
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const campaignName = String(body.campaignName || '').trim() || 'Broadcast Terjadwal';
      const scheduledAt = String(body.scheduledAt || '').trim();
      const templateText = String(body.templateText || '').trim();
      const targets = Array.isArray(body.targets) ? body.targets : [];
      const delayMinSec = Math.max(1, Number(body.delayMinSec) || 5);
      const delayMaxSec = Math.max(delayMinSec, Number(body.delayMaxSec) || delayMinSec);

      if (!scheduledAt || isNaN(new Date(scheduledAt).getTime())) {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({ ok: false, error: 'Tanggal & jam jadwal broadcast tidak valid.' })
        );
      }
      if (targets.length === 0) {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({ ok: false, error: 'Daftar target broadcast tidak boleh kosong.' })
        );
      }
      if (!templateText && !body.media?.data) {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({ ok: false, error: 'Pesan atau gambar broadcast wajib diisi.' })
        );
      }

      const compactTargets = targets.map((t) => ({
        nama: String(t.nama || 'Kak').slice(0, 80),
        kontak: String(t.kontak || '').replace(/[^0-9]/g, ''),
        varian: String(t.produkFavorit || t.varian || '').slice(0, 80),
        marketplace: String(t.sumberMarketplace || t.marketplace || '').slice(0, 40),
        provinsi: String(t.provinsi || '').slice(0, 50),
      })).filter((t) => t.kontak.length >= 8);

      if (compactTargets.length === 0) {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({ ok: false, error: 'Tidak ada nomor WA valid di daftar target.' })
        );
      }

      const record = {
        CampaignName: campaignName,
        ScheduledAt: new Date(scheduledAt).toISOString(),
        Status: 'SCHEDULED',
        DelayMinSec: delayMinSec,
        DelayMaxSec: delayMaxSec,
        TotalTargets: compactTargets.length,
        SentCount: 0,
        FailedCount: 0,
        HasMedia: Boolean(body.media?.data),
        MediaFilename: body.media?.filename ? String(body.media.filename) : '',
        MediaMimetype: body.media?.mimetype ? String(body.media.mimetype) : '',
        MediaBase64: body.media?.data ? String(body.media.data) : '',
        TemplateText: templateText,
        TargetsJson: JSON.stringify(compactTargets),
        LastError: '',
      };

      const createRes = await fetch(recordsUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(record),
      });
      if (!createRes.ok) {
        const txt = await createRes.text();
        res.statusCode = createRes.status;
        return res.end(
          JSON.stringify({
            ok: false,
            error: `Gagal menyimpan jadwal (HTTP ${createRes.status}): ${txt.slice(0, 160)}`,
          })
        );
      }
      const created = await createRes.json();
      res.statusCode = 200;
      return res.end(JSON.stringify({ ok: true, schedule: created }));
    }

    if (req.method === 'DELETE') {
      const id = Number(urlObj.searchParams.get('id') || 0);
      if (!id) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ ok: false, error: 'Missing schedule id' }));
      }
      const delRes = await fetch(recordsUrl, {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ Id: id }),
      });
      if (!delRes.ok) {
        const txt = await delRes.text();
        res.statusCode = delRes.status;
        return res.end(
          JSON.stringify({ ok: false, error: `Gagal menghapus jadwal: ${txt.slice(0, 120)}` })
        );
      }
      res.statusCode = 200;
      return res.end(JSON.stringify({ ok: true, id }));
    }

    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
  } catch (err) {
    res.statusCode = 502;
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Gagal mengakses jadwal broadcast',
      })
    );
  }
}
