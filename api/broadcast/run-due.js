/**
 * Scheduled Broadcast Runner
 * GET /api/broadcast/run-due         -> runs any SCHEDULED broadcast whose ScheduledAt <= now
 * GET /api/broadcast/run-due?id=123  -> forces running a specific SCHEDULED broadcast now
 * Can be called automatically by Dokploy Schedule / Cron (every 1-5 min) or from the dashboard UI.
 */

const DEFAULT_NOCODB_URL =
  'http://my-first-project-nocodb-084edc-103-253-245-232.sslip.io';
const DEFAULT_NOCODB_TOKEN = 'nc_pat_aI5rrbVnPOqSc4zfvcU3zbuguSHzMyDklYB0WM94';
const DEFAULT_SCHEDULES_TABLE_ID = 'mjdm6r5har8wf54';

const DEFAULT_WAHA_URL =
  'http://my-first-project-wahatri-hio63t-b2eea6-103-253-245-232.sslip.io';
const DEFAULT_WAHA_KEY = 'scentplus_waha_tri_2026';

function renderTemplate(template, rec) {
  const firstName = rec?.nama ? String(rec.nama).split(' ')[0] : 'Kak';
  const varian = rec?.varian || 'Scentplus';
  const marketplace = rec?.marketplace || 'Scentplus';
  const provinsi = rec?.provinsi || 'Indonesia';

  return String(template || '')
    .replace(/\{nama\}/gi, firstName)
    .replace(/\{varian\}/gi, varian)
    .replace(/\{marketplace\}/gi, marketplace)
    .replace(/\{provinsi\}/gi, provinsi);
}

function normalizeWa(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('08')) return `628${digits.slice(2)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  try {
    const nocoUrl = (
      process.env.VITE_NOCODB_URL ||
      process.env.NOCODB_URL ||
      DEFAULT_NOCODB_URL
    ).replace(/\/$/, '');
    const nocoToken =
      process.env.VITE_NOCODB_TOKEN ||
      process.env.NOCODB_TOKEN ||
      DEFAULT_NOCODB_TOKEN;
    const tableId =
      process.env.NOCODB_SCHEDULES_TABLE_ID || DEFAULT_SCHEDULES_TABLE_ID;

    const wahaUrl = (
      process.env.VITE_WAHA_URL ||
      process.env.WAHA_URL ||
      DEFAULT_WAHA_URL
    ).replace(/\/$/, '');
    const wahaKey =
      process.env.VITE_WAHA_API_KEY ||
      process.env.WAHA_API_KEY ||
      DEFAULT_WAHA_KEY;

    const nocoHeaders = {
      'xc-token': nocoToken,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    const recordsUrl = `${nocoUrl}/api/v2/tables/${tableId}/records`;

    const urlObj = new URL(req.url, 'http://localhost');
    const forceId = Number(urlObj.searchParams.get('id') || 0);

    const params = new URLSearchParams();
    params.set('limit', '10');
    params.set('where', forceId ? `(Id,eq,${forceId})` : '(Status,eq,SCHEDULED)');

    const listRes = await fetch(`${recordsUrl}?${params.toString()}`, {
      headers: nocoHeaders,
    });
    if (!listRes.ok) {
      res.statusCode = listRes.status;
      return res.end(JSON.stringify({ ok: false, error: 'Gagal membaca jadwal dari NocoDB' }));
    }

    const listJson = await listRes.json();
    const rows = Array.isArray(listJson.list) ? listJson.list : [];
    const now = Date.now();

    const dueRows = forceId
      ? rows.filter((r) => r.Status === 'SCHEDULED' || r.Status === 'FAILED')
      : rows.filter((r) => {
          const ts = new Date(r.ScheduledAt).getTime();
          return !isNaN(ts) && ts <= now;
        });

    if (dueRows.length === 0) {
      res.statusCode = 200;
      return res.end(JSON.stringify({ ok: true, executed: 0, message: 'Tidak ada jadwal jatuh tempo.' }));
    }

    // Process 1 due campaign per invocation to stay safely within serverless execution timeout
    const job = dueRows[0];
    let targets = [];
    try {
      targets = JSON.parse(job.TargetsJson || '[]');
    } catch {
      targets = [];
    }

    // Mark as RUNNING
    await fetch(recordsUrl, {
      method: 'PATCH',
      headers: nocoHeaders,
      body: JSON.stringify({ Id: job.Id, Status: 'RUNNING', LastError: '' }),
    });

    const delayMinMs = Math.max(1, Number(job.DelayMinSec) || 4) * 1000;
    const delayMaxMs = Math.max(delayMinMs, (Number(job.DelayMaxSec) || 4) * 1000);
    const hasMedia = Boolean(job.HasMedia && job.MediaBase64);
    const startIdx = Number(job.SentCount) || 0;

    let sentCount = startIdx;
    let failedCount = Number(job.FailedCount) || 0;
    let lastError = '';

    // Send up to 15 messages per serverless tick so we never hit timeout; if more remain, keep SCHEDULED for next tick
    const maxPerRun = 15;
    const endIdx = Math.min(targets.length, startIdx + maxPerRun);

    for (let i = startIdx; i < endIdx; i++) {
      const t = targets[i];
      const waId = normalizeWa(t.kontak);
      if (!waId) {
        failedCount++;
        continue;
      }

      const textBody = renderTemplate(job.TemplateText, t);
      const endpoint = hasMedia ? '/api/sendImage' : '/api/sendText';
      const wahaBody = hasMedia
        ? {
            session: 'default',
            chatId: `${waId}@c.us`,
            caption: textBody,
            file: {
              mimetype: job.MediaMimetype || 'image/jpeg',
              filename: job.MediaFilename || 'promo.jpg',
              data: job.MediaBase64,
            },
          }
        : {
            session: 'default',
            chatId: `${waId}@c.us`,
            text: textBody,
          };

      try {
        const sendRes = await fetch(`${wahaUrl}${endpoint}`, {
          method: 'POST',
          headers: {
            'X-Api-Key': wahaKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(wahaBody),
        });
        if (!sendRes.ok) {
          const errTxt = await sendRes.text();
          failedCount++;
          lastError = `HTTP ${sendRes.status}: ${errTxt.slice(0, 120)}`;
        } else {
          sentCount++;
        }
      } catch (err) {
        failedCount++;
        lastError = err && err.message ? err.message : 'Network error ke WAHA';
      }

      if (i < endIdx - 1) {
        const waitMs =
          delayMinMs === delayMaxMs
            ? delayMinMs
            : Math.floor(delayMinMs + Math.random() * (delayMaxMs - delayMinMs));
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 15000)));
      }
    }

    const isFinished = endIdx >= targets.length;
    const nextStatus = isFinished
      ? sentCount > 0 || targets.length === 0
        ? 'DONE'
        : 'FAILED'
      : 'SCHEDULED';

    await fetch(recordsUrl, {
      method: 'PATCH',
      headers: nocoHeaders,
      body: JSON.stringify({
        Id: job.Id,
        Status: nextStatus,
        SentCount: sentCount,
        FailedCount: failedCount,
        LastError: lastError,
      }),
    });

    res.statusCode = 200;
    return res.end(
      JSON.stringify({
        ok: true,
        executed: 1,
        jobId: job.Id,
        status: nextStatus,
        sentCount,
        failedCount,
        totalTargets: targets.length,
      })
    );
  } catch (err) {
    res.statusCode = 502;
    return res.end(
      JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : 'Gagal menjalankan jadwal broadcast',
      })
    );
  }
}
