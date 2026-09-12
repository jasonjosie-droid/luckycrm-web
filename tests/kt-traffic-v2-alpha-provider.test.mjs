// K-TRAFFIC-V2-α · T1 · provider.ts interface + types + ProviderError source-truth guard.
//
// Assertions cover: TrafficProvider interface shape · NormalizedResult union · ProviderError class
// with 11-code union · type export completeness.  Source-truth read (readFileSync) — provider.ts
// is .ts so cannot import at .mjs runtime; verify structure via regex per LKCRM convention
// (see tests/a11y-sortable-aria.test.mjs pattern).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'lib', 'enrich', 'provider.ts'), 'utf8');

test('T1-01 · provider.ts exports TrafficProvider interface', () => {
  assert.match(SRC, /export interface TrafficProvider\b/);
});

test('T1-02 · TrafficProvider has readonly id + displayName + fetch', () => {
  assert.match(SRC, /readonly id:\s*EnrichmentProviderId/);
  assert.match(SRC, /readonly displayName:\s*string/);
  assert.match(SRC, /fetch\(input:\s*TrafficFetchInput\):\s*Promise<NormalizedResult>/);
});

test('T1-03 · TrafficFetchInput requires domain + apiKey + scope (signal optional)', () => {
  assert.match(SRC, /export interface TrafficFetchInput/);
  assert.match(SRC, /domain:\s*string/);
  assert.match(SRC, /apiKey:\s*string/);
  assert.match(SRC, /scope:\s*TrafficScope/);
  assert.match(SRC, /signal\?:\s*AbortSignal/);
});

test('T1-04 · TrafficScope is 2-value union traffic|full', () => {
  assert.match(SRC, /export type TrafficScope\s*=\s*'traffic'\s*\|\s*'full'/);
});

test('T1-05 · NormalizedResult shape has metrics + extended + trend + sources + fetchedAt + creditSpent', () => {
  assert.match(SRC, /export type NormalizedResult\s*=\s*{/);
  assert.match(SRC, /metrics:\s*NormalizedMetrics/);
  assert.match(SRC, /extended:\s*NormalizedExtended/);
  assert.match(SRC, /trend:\s*NormalizedTrend/);
  assert.match(SRC, /sources:\s*NormalizedSources/);
  assert.match(SRC, /fetchedAt:\s*string/);
  assert.match(SRC, /creditSpent:\s*number/);
});

test('T1-06 · NormalizedMetrics 7 nullable fields (monthlyVisits, bounceRate, etc.)', () => {
  assert.match(SRC, /monthlyVisits:\s*number\s*\|\s*null/);
  assert.match(SRC, /bounceRate:\s*number\s*\|\s*null/);
  assert.match(SRC, /pagesPerVisit:\s*number\s*\|\s*null/);
  assert.match(SRC, /visitDuration:\s*number\s*\|\s*null/);
  assert.match(SRC, /globalRank:\s*number\s*\|\s*null/);
  assert.match(SRC, /countryRank:\s*number\s*\|\s*null/);
  assert.match(SRC, /category:\s*string\s*\|\s*null/);
});

test('T1-07 · NormalizedExtended has topCountries + topKeywords + monthlyTrend + DR/backlinks', () => {
  assert.match(SRC, /topCountries:\s*Array<\{\s*code:\s*string;\s*share:\s*number\s*\}>/);
  assert.match(SRC, /topKeywords:\s*Array<\{\s*keyword:\s*string;\s*volume:\s*number\s*\|\s*null\s*\}>/);
  assert.match(SRC, /monthlyTrend:\s*Record<string,\s*number>/);
  assert.match(SRC, /domainRating:\s*number\s*\|\s*null/);
  assert.match(SRC, /backlinkCount:\s*number\s*\|\s*null/);
  assert.match(SRC, /referringDomains:\s*number\s*\|\s*null/);
});

test('T1-08 · NormalizedTrend union has 4 literal values', () => {
  assert.match(SRC, /trend:\s*'Uptrend'\s*\|\s*'Neutral'\s*\|\s*'Downtrend'\s*\|\s*'Insufficient'/);
});

test('T1-09 · NormalizedSources has 9 fields matching GoAnyAPI TrafficSources', () => {
  const sourcesBlock = SRC.match(/export type NormalizedSources\s*=\s*{([^}]+)}/)?.[1] ?? '';
  const fieldsExpected = ['direct', 'searchOrganic', 'searchPaid', 'social', 'referrals', 'mail', 'displayAds', 'genAI', 'affiliate'];
  for (const f of fieldsExpected) {
    assert.match(sourcesBlock, new RegExp(`${f}:\\s*number\\s*\\|\\s*null`), `NormalizedSources missing ${f}`);
  }
});

test('T1-10 · ProviderErrorCode union covers 11 codes', () => {
  const codes = ['invalid_params', 'invalid_api_key', 'missing_api_key', 'invalid_api_key_owner',
    'insufficient_credits', 'rate_limit_exceeded', 'internal_error', 'validation_failure',
    'network_error', 'timeout', 'abort'];
  for (const c of codes) {
    assert.ok(SRC.includes(`'${c}'`), `ProviderErrorCode missing '${c}'`);
  }
});

test('T1-11 · ProviderError is a class extending Error', () => {
  assert.match(SRC, /export class ProviderError extends Error/);
  assert.match(SRC, /this\.name\s*=\s*'ProviderError'/);
});

test('T1-12 · ProviderError constructor takes code + message + optional retryAfter/httpStatus/providerId', () => {
  const ctor = SRC.match(/constructor\s*\([^)]+\)/s)?.[0] ?? '';
  assert.match(ctor, /public readonly code:\s*ProviderErrorCode/);
  assert.match(ctor, /message:\s*string/);
  assert.match(ctor, /public readonly retryAfter\?:\s*number/);
  assert.match(ctor, /public readonly httpStatus\?:\s*number/);
  assert.match(ctor, /public readonly providerId\?:\s*string/);
});

test('T1-13 · provider.ts imports EnrichmentProviderId from ./providers.mjs sidecar (D309 · luật 8e explicit ext)', () => {
  assert.match(SRC, /import type\s*\{\s*EnrichmentProviderId\s*\}\s*from\s*['"]\.\/providers\.mjs['"]/);
});

test('T1-14 · provider.ts has NO Prisma import (interface stays lean · A9)', () => {
  assert.doesNotMatch(SRC, /from\s*['"]@prisma\/client['"]/);
  assert.doesNotMatch(SRC, /from\s*['"]\.\.\/db['"]/);
});
