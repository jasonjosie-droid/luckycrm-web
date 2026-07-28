import { test, expect } from './fixtures';

test.describe('Dashboard & navigation', () => {
  test('dashboard loads with widget grid + Edit button', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('button', { name: /chỉnh sửa/i })).toBeVisible();
    // Widget count = default layout length
    const widgets = page.locator('[class*="card"]:has-text("Tổng accounts"), [class*="card"]:has-text("Alerts đang mở")');
    await expect(widgets.first()).toBeVisible({ timeout: 6000 });
  });

  test('editor mode reveals per-widget controls', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await page.getByRole('button', { name: /chỉnh sửa/i }).click();
    await expect(page.getByRole('button', { name: '↑' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '↓' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '✕' }).first()).toBeVisible();
  });

  test('sidebar navigation flows work', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await page.getByRole('link', { name: 'Accounts' }).click();
    await expect(page).toHaveURL(/\/accounts/);
    await page.getByRole('link', { name: 'Alerts' }).click();
    await expect(page).toHaveURL(/\/alerts/);
    await page.getByRole('link', { name: /anomaly/i }).click();
    await expect(page).toHaveURL(/\/anomalies/);
  });

  test('theme toggle persists in localStorage', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await page.getByRole('button', { name: /dark|light/i }).click();
    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    const saved = await page.evaluate(() => localStorage.getItem('lp-theme'));
    expect(saved).toBe(isDark ? 'dark' : 'light');
  });
});

test.describe('Mobile responsive', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('hamburger opens drawer', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: /open menu/i })).toBeVisible();
    await page.getByRole('button', { name: /open menu/i }).click();
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  });
});
