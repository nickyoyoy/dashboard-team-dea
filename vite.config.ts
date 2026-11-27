import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'wacommerce-proxy',
      configureServer(server) {
        server.middlewares.use('/api/wacommerce/chats-summary', async (_req, res) => {
          try {
            const apiKey = process.env.VITE_CRM_API_KEY || '';
            if (!apiKey) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: false, error: 'VITE_CRM_API_KEY not configured' }));
              return;
            }
            const fetchRes = await fetch('https://dashboard.wacommerce.id/api/public/v1/chats', {
              headers: {
                Authorization: `Bearer ${apiKey}`,
                Accept: 'application/json',
              },
            });
            if (!fetchRes.ok) {
              res.statusCode = fetchRes.status;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: false, error: `Upstream HTTP ${fetchRes.status}` }));
              return;
            }
            const json: any = await fetchRes.json();
            const list = Array.isArray(json?.data) ? json.data : [];
            const byDate: Record<string, { total: number; leadBaru: number; hotLead: number; waitingPayment: number; paid: number }> = {};
            for (const c of list) {
              if (!c || !c.updatedAt) continue;
              const ms = typeof c.updatedAt === 'number' ? c.updatedAt : Date.parse(c.updatedAt);
              if (isNaN(ms)) continue;
              const dStr = new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10);
              if (!byDate[dStr]) {
                byDate[dStr] = { total: 0, leadBaru: 0, hotLead: 0, waitingPayment: 0, paid: 0 };
              }
              byDate[dStr].total++;
              const st = String(c.status || '').toUpperCase();
              if (st.includes('PAID')) byDate[dStr].paid++;
              else if (st === 'WAITING_PAYMENT') byDate[dStr].waitingPayment++;
              else if (st === 'HOT_LEAD') byDate[dStr].hotLead++;
              else byDate[dStr].leadBaru++;
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true, totalAllTime: list.length, byDate }));
          } catch (err: unknown) {
            res.statusCode = 502;
            const message = err instanceof Error ? err.message : 'Failed to fetch chats summary';
            res.end(JSON.stringify({ ok: false, error: message }));
          }
        });

        server.middlewares.use('/api/wacommerce', async (req, res) => {
          try {
            const subPath = (req.url || '/').replace(/^\//, '');
            const apiKey = process.env.VITE_CRM_API_KEY || '';
            if (!apiKey) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ ok: false, error: 'VITE_CRM_API_KEY not configured' }));
              return;
            }
            const targetUrl = `https://dashboard.wacommerce.id/api/public/v1/${subPath}`;
            const fetchRes = await fetch(targetUrl, {
              headers: {
                Authorization: `Bearer ${apiKey}`,
                Accept: 'application/json',
              },
            });
            res.statusCode = fetchRes.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            const data = await fetchRes.text();
            res.end(data);
          } catch (err: unknown) {
            res.statusCode = 502;
            const message = err instanceof Error ? err.message : 'Failed to fetch from WACOMMERCE';
            res.end(JSON.stringify({ ok: false, error: message }));
          }
        });

        server.middlewares.use('/api/nocodb/records', async (req, res) => {
          try {
            const baseUrl = (
              process.env.VITE_NOCODB_URL ||
              'http://my-first-project-nocodb-084edc-103-253-245-232.sslip.io'
            ).replace(/\/$/, '');
            const token =
              process.env.VITE_NOCODB_TOKEN ||
              'nc_pat_aI5rrbVnPOqSc4zfvcU3zbuguSHzMyDklYB0WM94';
            const tableId = process.env.VITE_NOCODB_TABLE_ID || 'm9p1t50903viz2k';

            const queryPart = (req.url || '').includes('?')
              ? '?' + (req.url || '').split('?')[1]
              : '';
            const targetUrl = `${baseUrl}/api/v2/tables/${tableId}/records${queryPart}`;

            const fetchOpts: RequestInit = {
              method: req.method || 'GET',
              headers: {
                'xc-token': token,
                Accept: 'application/json',
              },
            };

            if (req.method === 'PATCH' || req.method === 'POST' || req.method === 'PUT') {
              (fetchOpts.headers as Record<string, string>)['Content-Type'] = 'application/json';
              const chunks: Buffer[] = [];
              for await (const chunk of req) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
              }
              fetchOpts.body = Buffer.concat(chunks).toString('utf8');
            }

            const fetchRes = await fetch(targetUrl, fetchOpts);
            res.statusCode = fetchRes.status;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            const data = await fetchRes.text();
            res.end(data);
          } catch (err: unknown) {
            res.statusCode = 502;
            const message = err instanceof Error ? err.message : 'Failed to fetch from NocoDB';
            res.end(JSON.stringify({ ok: false, error: message }));
          }
        });

        server.middlewares.use('/api/nocodb/marketplace', async (req, res) => {
          try {
            const { default: handler } = await import('./api/nocodb/marketplace.js');
            await handler(req, res);
          } catch (err: unknown) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            const message = err instanceof Error ? err.message : 'Failed to query NocoDB Master Database';
            res.end(JSON.stringify({ ok: false, error: message }));
          }
        });

        server.middlewares.use('/api/wacommerce/chats', async (req, res) => {
          try {
            const { default: handler } = await import('./api/wacommerce/chats.js');
            await handler(req, res);
          } catch (err: unknown) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            const message = err instanceof Error ? err.message : 'Failed to fetch WACommerce chats';
            res.end(JSON.stringify({ ok: false, error: message }));
          }
        });

        server.middlewares.use('/api/wacommerce/chat-detail', async (req, res) => {
          try {
            const { default: handler } = await import('./api/wacommerce/chat-detail.js');
            await handler(req, res);
          } catch (err: unknown) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            const message = err instanceof Error ? err.message : 'Failed to fetch WACommerce chat detail';
            res.end(JSON.stringify({ ok: false, error: message }));
          }
        });

        server.middlewares.use('/api/wacommerce/send-message', async (req, res) => {
          try {
            const { default: handler } = await import('./api/wacommerce/send-message.js');
            await handler(req, res);
          } catch (err: unknown) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            const message = err instanceof Error ? err.message : 'Failed to send WACommerce message';
            res.end(JSON.stringify({ ok: false, error: message }));
          }
        });

        const wahaRoutes = [
          ['/api/cdp', './api/cdp/index.js'],
          ['/api/waha/session', './api/waha/session.js'],
          ['/api/waha/chats', './api/waha/chats.js'],
          ['/api/waha/messages', './api/waha/messages.js'],
          ['/api/waha/send', './api/waha/send.js'],
        ] as const;

        for (const [route, modPath] of wahaRoutes) {
          server.middlewares.use(route, async (req, res) => {
            try {
              const { default: handler } = await import(modPath);
              await handler(req, res);
            } catch (err: unknown) {
              res.statusCode = 502;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              const message = err instanceof Error ? err.message : `Failed on ${route}`;
              res.end(JSON.stringify({ ok: false, error: message }));
            }
          });
        }
      },
    },
  ],
  server: {
    port: 3001,
    host: true,
  },
});
