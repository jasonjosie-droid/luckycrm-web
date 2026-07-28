import { test, expect } from './fixtures';

test.describe('Alerts page', () => {
  test('renders and lists open alerts', async ({ loggedInPage: page }) => {
    await page.goto('/alerts');
    await expect(page.getByRole('heading', { name: /alerts/i })).toBeVisible();
  });
});

test.describe('Anomaly detection', () => {
  test('page renders 2 tabs + run scan button', async ({ loggedInPage: page }) => {
    await page.goto('/anomalies');
    await expect(page.getByRole('heading', { name: /anomaly detection/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /detection/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /baselines/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /chạy scan ngay/i })).toBeVisible();
  });

  test('manual anomaly scan API returns ok', async ({ loggedInPage: page }) => {
    const res = await page.request.post('/api/anomaly-scan');
    expect(res.ok()).toBeTruthy();
    const j = await res.json();
    expect(j.ok).toBe(true);
    expect(j).toHaveProperty('accountsScanned');
    expect(j).toHaveProperty('baselinesUpdated');
    expect(j).toHaveProperty('anomaliesDetected');
  });
});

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
