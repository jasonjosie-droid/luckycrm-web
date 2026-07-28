import { test, expect, createApiKey } from './fixtures';

test.describe('Public API v1 with API keys', () => {
  test('unauthorized without Bearer token', async ({ page }) => {
    const res = await page.request.get('/api/v1/health');
    expect(res.status()).toBe(401);
    const j = await res.json();
    expect(j.error).toBe('missing-authorization-bearer');
  });

  test('rejects invalid key', async ({ page }) => {
    const res = await page.request.get('/api/v1/health', {
      headers: { Authorization: 'Bearer lp_live_bogus_key_that_is_not_real' },
    });
    expect(res.status()).toBe(401);
  });

  test('valid key hits /v1/health and /v1/accounts', async ({ loggedInPage: page }) => {
    const key = await createApiKey(page, 'E2E-public-api');

    const health = await page.request.get('/api/v1/health', {
      headers: { Authorization: `Bearer ${key}` },
    });
    expect(health.ok()).toBeTruthy();
    const healthBody = await health.json();
    expect(healthBody.ok).toBe(true);
    expect(healthBody.api).toBe('v1');
    expect(healthBody.scopes).toContain('*');

    const accounts = await page.request.get('/api/v1/accounts?limit=5', {
      headers: { Authorization: `Bearer ${key}` },
    });
    expect(accounts.ok()).toBeTruthy();
    const accBody = await accounts.json();
    expect(accBody.ok).toBe(true);
    expect(Array.isArray(accBody.items)).toBe(true);
    expect(accBody).toHaveProperty('total');
  });

  test('revoked key returns 401', async ({ loggedInPage: page }) => {
    const key = await createApiKey(page, 'E2E-revoke-test');
    // Find the key id from list, then revoke
    const listRes = await page.request.get('/api/api-keys');
    const list = await listRes.json();
    const target = list.items.find((k: { name: string }) => k.name === 'E2E-revoke-test');
    expect(target).toBeDefined();
    await page.request.delete(`/api/api-keys/${target.id}`);

    const revokedProbe = await page.request.get('/api/v1/health', {
      headers: { Authorization: `Bearer ${key}` },
    });
    expect(revokedProbe.status()).toBe(401);
  });

  test('scope enforcement: alerts:read scope only', async ({ loggedInPage: page }) => {
    const res = await page.request.post('/api/api-keys', {
      data: { name: 'E2E-scoped', scopes: ['alerts:read'] },
    });
    const { key } = await res.json();
    const health = await page.request.get('/api/v1/health', {
      headers: { Authorization: `Bearer ${key}` },
    });
    expect(health.status()).toBe(403);
    const alerts = await page.request.get('/api/v1/alerts', {
      headers: { Authorization: `Bearer ${key}` },
    });
    expect(alerts.ok()).toBeTruthy();
  });
});
