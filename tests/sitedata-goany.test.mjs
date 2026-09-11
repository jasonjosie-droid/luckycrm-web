// K-TRAFFIC-V2-α · T4 · sitedata-goany.ts adapter + fixtures source-truth guard.
//
// RULES §3.5: NO hits to api.goanyapi.com. Adapter is .ts (no runtime import); verify structure
// via readFileSync + regex, cross-check fixture JSON shape matches adapter's expected input.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'lib', 'enrich', 'providers', 'sitedata-goany.ts'), 'utf8');
const FX_TRAFFIC = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'goanyapi', 'mangadex-traffic.json'), 'utf8'));
const FX_DR = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'goanyapi', 'mangadex-dr.json'), 'utf8'));
const FX_BACKLINK = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'goanyapi', 'mangadex-backlink.json'), 'utf8'));

test('T4-01 · adapter exports sitedataGoany const with id=sitedata-goany + displayName', () => {
  assert.match(SRC, /export const sitedataGoany:\s*TrafficProvider/);
  assert.match(SRC, /id:\s*['"]sitedata-goany['"]/);
  assert.match(SRC, /displayName:\s*['"]SiteData \(GoAnyAPI\)['"]/);
});

test('T4-02 · BASE URL points at api.goanyapi.com/api/v1', () => {
  assert.match(SRC, /const BASE\s*=\s*['"]https:\/\/api\.goanyapi\.com\/api\/v1['"]/);
});

test('T4-03 · CALL_TIMEOUT_MS = 15_000 (15s ceiling per vế ⑥ RESPONSE TIME)', () => {
  assert.match(SRC, /const CALL_TIMEOUT_MS\s*=\s*15_000/);
});

test('T4-04 · Bearer auth: Authorization: `Bearer ${apiKey}`', () => {
  assert.match(SRC, /Authorization:\s*`Bearer \$\{opts\.apiKey\}`/);
});

test('T4-05 · /traffic call uses month=3 (per §3.2 GOANYAPI · scope traffic = 2 credits)', () => {
  assert.match(SRC, /path:\s*['"]\/traffic['"],\s*query:\s*\{\s*domain:\s*input\.domain,\s*month:\s*['"]3['"]\s*\}/);
});

test('T4-06 · scope=full triggers Promise.all(/dr + /backlink) parallel', () => {
  assert.match(SRC, /input\.scope\s*===\s*['"]full['"]/);
  assert.match(SRC, /Promise\.all\(\[[\s\S]*?path:\s*['"]\/dr['"][\s\S]*?path:\s*['"]\/backlink['"]/);
});

test('T4-07 · creditSpent = 2 + (dr ? 2 : 0) + (backlink ? 4 : 0) — scope full = 8', () => {
  assert.match(SRC, /const creditSpent\s*=\s*2\s*\+\s*\(input\.dr\s*\?\s*2\s*:\s*0\)\s*\+\s*\(input\.backlink\s*\?\s*4\s*:\s*0\)/);
});

test('T4-08 · Engagments typo preserved + Engagements fallback for future spelling fix', () => {
  assert.match(SRC, /t\.Engagments\s*\?\?\s*t\.Engagements/);
});

test('T4-09 · 429 mapped to rate_limit_exceeded with Retry-After parse (numeric + HTTP-date)', () => {
  assert.match(SRC, /if\s*\(status\s*===\s*429\)\s*return\s*['"]rate_limit_exceeded['"]/);
  assert.match(SRC, /const asNum\s*=\s*Number\(retryHeader\)/);
  assert.match(SRC, /parseHttpDateSeconds\(retryHeader\)/);
});

test('T4-10 · 402 → insufficient_credits (FATAL, no retry per throttle.ts)', () => {
  assert.match(SRC, /if\s*\(status\s*===\s*402\)\s*return\s*['"]insufficient_credits['"]/);
});

test('T4-11 · 401 → invalid_api_key + 403 → invalid_api_key_owner', () => {
  assert.match(SRC, /if\s*\(status\s*===\s*401\)\s*return\s*['"]invalid_api_key['"]/);
  assert.match(SRC, /if\s*\(status\s*===\s*403\)\s*return\s*['"]invalid_api_key_owner['"]/);
});

test('T4-12 · ProviderError instances carry providerId="sitedata-goany"', () => {
  const providerErrors = [...SRC.matchAll(/new ProviderError\([^)]+\)/g)];
  assert.ok(providerErrors.length >= 3, `expect ≥3 ProviderError instances, got ${providerErrors.length}`);
  const withProviderId = providerErrors.filter((m) => m[0].includes("'sitedata-goany'"));
  assert.ok(withProviderId.length >= 3, `expect ≥3 to carry providerId 'sitedata-goany'`);
});

test('T4-13 · abort branch: caller signal.aborted → ProviderError code=abort', () => {
  assert.match(SRC, /opts\.signal\?\.aborted[\s\S]*?new ProviderError\(['"]abort['"]/);
});

test('T4-14 · timeout branch: 15s ceiling → ProviderError code=timeout', () => {
  assert.match(SRC, /new ProviderError\(['"]timeout['"]/);
});

test('T4-15 · adapter goes through throttled5Rps + callWithRetry (5 RPS + 3-attempt chain)', () => {
  assert.match(SRC, /callWithRetry\(\(\)\s*=>\s*throttled5Rps\(opts\.apiKey,\s*doFetch\),\s*\{\s*maxAttempts:\s*3\s*\}\)/);
});

test('T4-16 · adapter calls recordCreditBalance from ../credit-balance for all 3 endpoint echoes', () => {
  assert.match(SRC, /import\s*\{\s*recordCreditBalance\s*\}\s*from\s*['"]\.\.\/credit-balance['"]/);
  const recordCalls = SRC.match(/recordCreditBalance\(/g) ?? [];
  assert.ok(recordCalls.length >= 3, `expect ≥3 recordCreditBalance calls (traffic/dr/backlink), got ${recordCalls.length}`);
});

test('T4-17 · adapter has NO api-key fallback to env (LINH HOẠT vế ①: caller resolve only)', () => {
  assert.doesNotMatch(SRC, /process\.env/);
});

test('T4-18 · fixture mangadex-traffic.json shape has GoAnyEnvelope + Engagments typo + TopCountryShares', () => {
  assert.strictEqual(FX_TRAFFIC.code, 'success');
  assert.strictEqual(typeof FX_TRAFFIC.data.Engagments.Visits, 'string');
  assert.strictEqual(FX_TRAFFIC.data.Engagments.Visits, '48954756');
  assert.strictEqual(FX_TRAFFIC.data.TopCountryShares[0].CountryCode, 'US');
  assert.strictEqual(FX_TRAFFIC.data.TopCountryShares[0].Value, 0.375);
  assert.ok(Array.isArray(FX_TRAFFIC.data.TopKeywords));
  assert.strictEqual(FX_TRAFFIC.data.TrafficSources.SearchPaid, 0.005);
});

test('T4-19 · fixture mangadex-dr.json has domain_rating (integer 0..100) + ahrefs_rank + remainingCredits', () => {
  assert.strictEqual(FX_DR.data.domain_rating, 78);
  assert.strictEqual(typeof FX_DR.data.ahrefs_rank, 'number');
  assert.strictEqual(typeof FX_DR.data.remainingCredits, 'number');
});

test('T4-20 · fixture mangadex-backlink.json has backlinks + refdomains + remainingCredits', () => {
  assert.strictEqual(typeof FX_BACKLINK.data.backlinks, 'number');
  assert.strictEqual(typeof FX_BACKLINK.data.refdomains, 'number');
  assert.strictEqual(typeof FX_BACKLINK.data.remainingCredits, 'number');
});
