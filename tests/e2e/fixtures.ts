import { test as base, expect, Page } from '@playwright/test';

export const OWNER_EMAIL = process.env.SEED_ADMIN_EMAIL || 'e2e-owner@luckycrm.local';
export const OWNER_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'e2e-lucky-123';
export const DEVICE_TOKEN = process.env.EXTENSION_DEVICE_TOKEN || 'test-device-token';

export async function loginAs(page: Page, email = OWNER_EMAIL, password = OWNER_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/mật khẩu|password/i).fill(password);
  await page.getByRole('button', { name: /đăng nhập/i }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 12_000 });
}

export async function createApiKey(page: Page, name = 'E2E test'): Promise<string> {
  const res = await page.request.post('/api/api-keys', {
    data: { name, scopes: ['*'] },
  });
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  return json.key as string;
}

type Fixtures = { loggedInPage: Page };

export const test = base.extend<Fixtures>({
  loggedInPage: async ({ page }, use) => {
    await loginAs(page);
    await use(page);
  },
});

export { expect };
