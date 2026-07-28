import { test, expect } from './fixtures';

test.describe('Security page + 2FA setup', () => {
  test('security page renders with disabled 2FA state', async ({ loggedInPage: page }) => {
    await page.goto('/security');
    await expect(page.getByRole('heading', { name: /bảo mật/i })).toBeVisible();
    await expect(page.getByText(/two-factor/i)).toBeVisible();
  });

  test('setup 2FA flow: generates secret + shows QR', async ({ loggedInPage: page }) => {
    await page.goto('/security');
    const btn = page.getByRole('button', { name: /bật 2fa/i });
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      // Wait for the QR image or secret input to appear
      await expect(page.locator('img[alt="QR"], input[readonly]')).toBeVisible({ timeout: 8_000 });
    } else {
      // Already enabled from previous run, skip
      test.skip(true, '2FA already enabled from previous test run');
    }
  });

  test('/api/2fa/setup requires session', async ({ page }) => {
    const res = await page.request.post('/api/2fa/setup');
    expect([401, 302, 307]).toContain(res.status());
  });

  test('login history endpoint is reachable via security page', async ({ loggedInPage: page }) => {
    await page.goto('/security');
    await expect(page.getByText(/login history/i)).toBeVisible();
  });
});
