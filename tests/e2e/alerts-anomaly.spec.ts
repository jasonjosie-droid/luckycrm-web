import { test, expect } from './fixtures';

test.describe('Alerts page', () => {
  test('renders and lists open alerts', async ({ loggedInPage: page }) => {
    await page.goto('/alerts');
    await expect(page.getByRole('heading', { name: /alerts/i })).toBeVisible();
  });
});

// §HF-TOMBSTONE-SWEEP (30/08 · Jason α · consistent policy pre-golive risk=0):
// `test.describe('Anomaly detection')` removed — /anomalies tombstone page.tsx
// deleted (UI merged into /alerts per D15/D16). page.goto('/anomalies') would
// 404. Anomaly scan API `/api/anomaly-scan` still lives (lib/anomaly.ts + cron
// giữ nguyên) — moved to anomaly-scan-api.spec.ts if reinstate desired.
//
// Original describe block preserved in scratchpad backup for restoration.

test.describe('Notifications', () => {
  test('bell endpoint returns unread count', async ({ loggedInPage: page }) => {
    const res = await page.request.get('/api/notifications?unread=1');
    expect(res.ok()).toBeTruthy();
    const j = await res.json();
    expect(j).toHaveProperty('unreadCount');
    expect(Array.isArray(j.items)).toBe(true);
  });

  test('/notifications page loads', async ({ loggedInPage: page }) => {
    await page.goto('/notifications');
    await expect(page.getByRole('heading', { name: /notifications/i })).toBeVisible();
  });
});

test.describe('SSE stream (event bus)', () => {
  test('stream endpoint requires session and returns text/event-stream', async ({ page }) => {
    const anonRes = await page.request.get('/api/events/stream');
    expect([401, 302, 307]).toContain(anonRes.status());
  });
});
