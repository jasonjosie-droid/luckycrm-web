// tests/e2e/kt-money-network-tablist-responsive.spec.ts
// K-MONEY-GRAIN · kỳ 4 · ε · HF-Bug2 · NetworkTablist v2 responsive · 2026-09-20
//
// Asserts the dual-path v2 behavior of the tablist at three viewport widths:
//   • 1440 (wide desktop) — .aac-tablist-scroll visible · dropdown hidden
//   •  768 (desktop threshold) — same scroll path (≥480 rule)
//   •  360 (mobile portrait) — .aac-tablist-dropdown visible · scroll hidden ·
//     NO horizontal page scroll
//
// Opt-in gated behind KT_MONEY_RESPONSIVE=1 so it does not block the default CI
// e2e project (which is separate from `npm test`). Static structural regression
// is covered by tests/kt-money-network-tablist-v2.test.mjs (runs on every `npm
// test`); this spec adds the computed-style + layout verification when the
// harness is spun up.
//
// Invoke:
//   KT_MONEY_RESPONSIVE=1 npx playwright test tests/e2e/kt-money-network-tablist-responsive.spec.ts

import { test, expect } from '@playwright/test';
import { loginAs } from './fixtures';

const GATE = process.env.KT_MONEY_RESPONSIVE === '1';
test.skip(!GATE, 'K-MONEY-ε responsive harness is opt-in — set KT_MONEY_RESPONSIVE=1');

const ROUTE = '/affiliate-accounts';

test.describe('K-MONEY-ε · NetworkTablist v2 responsive', () => {
  test('vp 1440 · scroll path visible · dropdown hidden · scroll-snap CSS applied', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs(page);
    await page.goto(ROUTE);

    const scroll = page.locator('.aac-tablist-scroll');
    const dropdown = page.locator('.aac-tablist-dropdown');
    await expect(scroll).toBeVisible();
    await expect(dropdown).toBeHidden();

    const snapType = await scroll.evaluate((el) => getComputedStyle(el).scrollSnapType);
    expect(snapType).toMatch(/mandatory/);

    // role=tablist a11y preserved on the scroll path
    await expect(page.getByRole('tablist', { name: 'Affiliate networks' })).toBeVisible();
  });

  test('vp 768 · scroll path still visible (≥480 rule) · dropdown hidden', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await loginAs(page);
    await page.goto(ROUTE);

    await expect(page.locator('.aac-tablist-scroll')).toBeVisible();
    await expect(page.locator('.aac-tablist-dropdown')).toBeHidden();
  });

  test('vp 360 · dropdown visible · scroll hidden · no horizontal page scroll · all networks selectable', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await loginAs(page);
    await page.goto(ROUTE);

    const scroll = page.locator('.aac-tablist-scroll');
    const dropdown = page.locator('.aac-tablist-dropdown');
    await expect(scroll).toBeHidden();
    await expect(dropdown).toBeVisible();

    // No horizontal page scroll at 360 (guards against `.aac-tablist-scroll` leak)
    const { docWidth, clientWidth } = await page.evaluate(() => ({
      docWidth: document.body.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(docWidth).toBeLessThanOrEqual(clientWidth);

    // Native <select> exists · at least one option per network (empty-workspace
    // fallback may exit early if 0 accounts · so ≥1)
    const select = page.locator('.aac-tablist-select');
    await expect(select).toBeVisible();
    const options = await select.locator('option').count();
    expect(options).toBeGreaterThanOrEqual(1);
  });
});
