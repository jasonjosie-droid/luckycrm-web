import { test, expect } from './fixtures';
import { createServer, Server } from 'http';

test.describe('Webhooks (Phase 24)', () => {
  let webhookServer: Server;
  let receivedPayloads: Array<{ headers: Record<string, string>; body: string }> = [];
  let webhookPort: number;

  test.beforeAll(async () => {
    webhookServer = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        receivedPayloads.push({ headers: req.headers as Record<string, string>, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
    });
    await new Promise<void>((resolve) => webhookServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = webhookServer.address();
    webhookPort = typeof addr === 'object' && addr ? addr.port : 0;
  });

  test.afterAll(async () => {
    await new Promise<void>((resolve) => webhookServer.close(() => resolve()));
  });

  test('create webhook, test dispatch, verify HMAC signature header', async ({ loggedInPage: page }) => {
    receivedPayloads = [];
    const create = await page.request.post('/api/webhooks', {
      data: {
        name: 'E2E test webhook',
        url: `http://127.0.0.1:${webhookPort}/hook`,
        events: ['alert-created'],
      },
    });
    expect(create.ok()).toBeTruthy();
    const { webhook } = await create.json();
    expect(webhook.id).toBeDefined();
    expect(webhook.secret).toMatch(/^whsec_/);

    const testRes = await page.request.post(`/api/webhooks/${webhook.id}/test`);
    expect(testRes.ok()).toBeTruthy();
    const testBody = await testRes.json();
    expect(testBody.ok).toBe(true);

    await new Promise((r) => setTimeout(r, 400));
    expect(receivedPayloads.length).toBeGreaterThan(0);
    const p = receivedPayloads[0];
    expect(p.headers['x-lucky-signature']).toMatch(/^t=\d+,v1=[0-9a-f]+$/);
    expect(p.headers['x-lucky-event']).toBe('test');
    const bodyJson = JSON.parse(p.body);
    expect(bodyJson.event).toBe('test');
  });
});

test.describe('Scheduled reports (Phase 21)', () => {
  test('reports list endpoint responds', async ({ loggedInPage: page }) => {
    await page.goto('/reports');
    await expect(page.getByRole('heading', { name: /scheduled reports|reports/i })).toBeVisible();
  });

  test('report preview generates HTML snapshot', async ({ loggedInPage: page }) => {
    const res = await page.request.get('/api/reports/preview?kind=DAILY_SUMMARY');
    expect(res.ok()).toBeTruthy();
    const j = await res.json();
    expect(j.ok).toBe(true);
    expect(j.snapshot).toBeDefined();
  });
});
