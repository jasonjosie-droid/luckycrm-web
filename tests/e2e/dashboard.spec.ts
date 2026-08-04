import { test, expect } from './fixtures';

test.describe('Dashboard & navigation', () => {
  test('dashboard route loads with heading', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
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
});

test.describe('Mobile responsive', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('mobile dashboard loads', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });
});
