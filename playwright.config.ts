import { defineConfig, devices } from '@playwright/test';
import { checkTestDatabaseUrl } from './tests/_lib/test-db-safety.mjs';

const PORT = process.env.PLAYWRIGHT_PORT || '3100';
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${PORT}`;

// K-DS-GUARD · LÔ 0 · 0.a · MASTER B+ ruling + pre-commit correction 3:
//   · DATABASE_URL_TEST is the ONLY URL the webServer accepts. No fallback (the old
//     `|| 'file:./test.db'` was stale since the Postgres migration in commit 2695ce4).
//     Safety rail lives in tests/_lib/test-db-safety.mjs.
//   · The anchor tests/kt-ds-render-viewports.test.mjs enforces the rail before spawn
//     for the "via anchor" invocation path.
//   · This config ALSO enforces the rail at config load time for the direct-invocation
//     bypass (`npx playwright test tests/e2e/kt-ds-render-viewports.spec.ts` with
//     KT_DS_RENDER=1 and no DATABASE_URL_TEST): without this check, `next start` would
//     silently load `.env`'s DATABASE_URL. Refuse loudly instead.
//   · When the harness runs Ⓜ mutations only (KT_DS_MUTATIONS=1 without KT_DS_RENDER=1),
//     the tests use page.setContent() and never navigate to the app, so the webServer
//     is skipped — this lets the mutation Ⓜ RED→GREEN run on any host without a DB.
const MUTATIONS_ONLY = process.env.KT_DS_MUTATIONS === '1' && process.env.KT_DS_RENDER !== '1';
if (!MUTATIONS_ONLY) {
  const rail = checkTestDatabaseUrl(process.env);
  if (!rail.ok) {
    throw new Error(
      `[playwright.config] REFUSE · ${rail.reason}\n`
      + `Provision a test DB and export DATABASE_URL_TEST, or invoke the anchor via\n`
      + `  KT_DS_MUTATIONS=1 node tests/kt-ds-render-viewports.test.mjs\n`
      + `for the server-free Ⓜ RED→GREEN suite.`,
    );
  }
}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  timeout: 30_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 8_000,
    navigationTimeout: 15_000,
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-mobile', use: { ...devices['iPhone 13'] } },
  ],
  webServer: MUTATIONS_ONLY ? undefined : {
    command: `npm run start -- -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NODE_ENV: 'test',
      // No `|| 'file:./test.db'` fallback — required by MASTER B+.
      DATABASE_URL: process.env.DATABASE_URL_TEST as string,
      JWT_SECRET: 'test-jwt-secret-32-chars-minimum-ok',
      AUTH_SECRET: 'test-auth-secret-32-chars-minimum-ok',
      EXTENSION_DEVICE_TOKEN: 'test-device-token',
      SEED_ADMIN_EMAIL: 'e2e-owner@luckycrm.local',
      SEED_ADMIN_PASSWORD: 'e2e-lucky-123',
    },
  },
});
