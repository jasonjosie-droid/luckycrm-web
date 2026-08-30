import { test, expect } from './fixtures';

test.describe('Search v2 (Cmd+K)', () => {
  test('Ctrl+K opens command palette', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await page.keyboard.press('Control+K');
    await expect(page.getByPlaceholder(/search accounts.*campaigns/i)).toBeVisible();
  });

  test('empty palette shows recent searches label', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await page.keyboard.press('Control+K');
    await expect(page.getByText(/recent searches/i)).toBeVisible();
  });

  test('typing triggers search API v2 with facet chips', async ({ loggedInPage: page }) => {
    await page.goto('/dashboard');
    await page.keyboard.press('Control+K');
    await page.getByPlaceholder(/search accounts/i).fill('dashboard');
    // Wait for API + facet chips
    await expect(page.getByRole('button', { name: /pages · /i }).first()).toBeVisible({ timeout: 5000 });
  });

  // §HF-SEARCH (30/08 · Jason phán α · CommandPalette Ctrl+K covers 100% search
  // use case · one UX paradigm): /search full-page + SearchClient DELETED.
  // Previous test('/search page URL-driven with query') removed here — guard
  // target `src/app/(dash)/search/page.tsx` gone. Palette tests above (Ctrl+K
  // opens · empty state · facet chips) + /api/v2/search API test below
  // (endpoint stays alive since palette calls it) cover full functionality.

  test('/api/v2/search returns ranked hits', async ({ loggedInPage: page }) => {
    const res = await page.request.get('/api/v2/search?q=dashboard');
    expect(res.ok()).toBeTruthy();
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(Array.isArray(json.hits)).toBe(true);
    expect(json.tookMs).toBeGreaterThanOrEqual(0);
    if (json.hits.length > 0) {
      const dashPage = json.hits.find((h: { type: string; title: string }) => h.type === 'page' && /dashboard/i.test(h.title));
      expect(dashPage).toBeDefined();
      expect(dashPage.score).toBeGreaterThan(0);
    }
  });
});
