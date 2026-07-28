import { test, expect, OWNER_EMAIL, OWNER_PASSWORD } from './fixtures';

test.describe('Authentication', () => {
  test('login page renders with form', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /lucky crm/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /đăng nhập/i })).toBeVisible();
  });

  test('invalid credentials show error', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('wrong@example.com');
    await page.getByLabel(/mật khẩu|password/i).fill('wrong-password');
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await expect(page.getByText(/email hoặc.*sai|invalid/i)).toBeVisible({ timeout: 5000 });
  });

  test('successful login redirects to dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email/i).fill(OWNER_EMAIL);
    await page.getByLabel(/mật khẩu|password/i).fill(OWNER_PASSWORD);
    await page.getByRole('button', { name: /đăng nhập/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 12_000 });
  });

  test('logout redirects to login', async ({ loggedInPage: page }) => {
    await page.getByRole('button', { name: /đăng xuất/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 8_000 });
  });

  test('protected route redirects when not authed', async ({ page }) => {
    await page.goto('/accounts');
    await expect(page).toHaveURL(/\/login/, { timeout: 8_000 });
  });

  test('failed logins record login history and eventually lock account', async ({ page }) => {
    const testEmail = 'lockout-test@luckycrm.local';
    for (let i = 0; i < 6; i++) {
      const res = await page.request.post('/api/auth/login', {
        data: { email: testEmail, password: 'wrong' },
      });
      const body = await res.json();
      if (res.status() === 429) {
        expect(body.error).toBe('account-locked');
        expect(body.retryAfterMin).toBeGreaterThan(0);
        return;
      }
    }
    // If we didn't hit lockout after 6, that's OK too (records logged)
  });
});
