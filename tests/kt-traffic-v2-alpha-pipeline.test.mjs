// K-TRAFFIC-V2-α · T5 · pipeline.ts + route source-truth guard (registry consume, shape rename).
//
// Verifies: EnrichResult shape rename similarweb → traffic (D389) · cache id template uses providerId
// (not hardcoded 'similarweb-free') · TTL constants · env-var bootstrap wired in route · SSE payload
// visits (not monthlyVisits).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PIPELINE = readFileSync(join(ROOT, 'src', 'lib', 'enrich', 'pipeline.ts'), 'utf8');
const ROUTE_ENRICH = readFileSync(join(ROOT, 'src', 'app', 'api', 'enrich', '[domain]', 'route.ts'), 'utf8');
const ROUTE_SSE = readFileSync(join(ROOT, 'src', 'app', 'api', 'traffic-batches', '[id]', 'enrich', 'route.ts'), 'utf8');

test('T5-01 · pipeline.ts imports getProvider from ./registry (registry consume, no direct adapter import)', () => {
  assert.match(PIPELINE, /import\s*\{\s*getProvider\s*\}\s*from\s*['"]\.\/registry['"]/);
  assert.doesNotMatch(PIPELINE, /from\s*['"]\.\/providers\/sitedata-goany['"]/);
});

test('T5-02 · pipeline.ts has NO fetchSimilarwebFree import (A1 evidence: refactor complete)', () => {
  assert.doesNotMatch(PIPELINE, /fetchSimilarwebFree/);
  assert.doesNotMatch(PIPELINE, /from\s*['"]\.\/similarweb['"]/);
});

test('T5-03 · EnrichResult shape renamed similarweb → traffic (D389 field rename)', () => {
  assert.match(PIPELINE, /traffic\?:\s*\{[\s\S]*?visits:\s*number\s*\|\s*null[\s\S]*?domainRating:\s*number\s*\|\s*null[\s\S]*?backlinkCount:\s*number\s*\|\s*null[\s\S]*?\}/);
  assert.doesNotMatch(PIPELINE, /similarweb\?:\s*\{/);
});

test('T5-04 · EnrichResult has provider: EnrichmentProviderId field (was absent before α)', () => {
  assert.match(PIPELINE, /provider:\s*EnrichmentProviderId/);
});

test('T5-05 · Cache id template uses ${providerId}::${domain}::latest (not hardcoded provider name)', () => {
  assert.match(PIPELINE, /`\$\{providerId\}::\$\{domain\}::latest`/);
  assert.doesNotMatch(PIPELINE, /`similarweb-free::/);
});

test('T5-06 · TTL constants preserved (SUCCESS 24h / EMPTY 10min / ERROR 60s)', () => {
  assert.match(PIPELINE, /SUCCESS_TTL_MS\s*=\s*24\s*\*\s*60\s*\*\s*60\s*\*\s*1000/);
  assert.match(PIPELINE, /EMPTY_TTL_MS\s*=\s*10\s*\*\s*60\s*\*\s*1000/);
  assert.match(PIPELINE, /ERROR_TTL_MS\s*=\s*60\s*\*\s*1000/);
});

test('T5-07 · EnrichDomainOptions has providerId + apiKey + scope + signal', () => {
  assert.match(PIPELINE, /export interface EnrichDomainOptions/);
  assert.match(PIPELINE, /providerId\?:\s*EnrichmentProviderId/);
  assert.match(PIPELINE, /apiKey\?:\s*string/);
  assert.match(PIPELINE, /scope\?:\s*TrafficScope/);
  assert.match(PIPELINE, /signal\?:\s*AbortSignal/);
});

test('T5-08 · Default provider is sitedata-goany (D389 sole provider today)', () => {
  assert.match(PIPELINE, /DEFAULT_PROVIDER_ID:\s*EnrichmentProviderId\s*=\s*['"]sitedata-goany['"]/);
});

test('T5-09 · fetchAndCacheTraffic wraps provider.fetch in try/catch + ProviderError-aware error path', () => {
  assert.match(PIPELINE, /catch\s*\(err\)\s*\{/);
  assert.match(PIPELINE, /err instanceof ProviderError/);
});

// K-TRAFFIC-V2-γ · post-SWAP-α-ENV (D386) · T5-10 + T5-11 flipped from α bootstrap guard
// to γ swap guard. α bootstrap pattern (`process.env.SITEDATA_GOANY_API_KEY` + status 503)
// removed by γ; route now consumes β `resolveEnrichmentKey` and surfaces 403 on
// MissingEnrichmentKeyError. Original α test rows kept the SWAP anchor comment; γ closes
// the anchor loop here so the α test file stays green post-γ land.
test('T5-10 · Route /api/enrich/[domain] no longer reads env (post-γ SWAP-α-ENV · D386)', () => {
  assert.doesNotMatch(ROUTE_ENRICH, /process\.env\.SITEDATA_GOANY_API_KEY/);
  assert.match(ROUTE_ENRICH, /K-TRAFFIC-V2-γ · consumes β resolveEnrichmentKey/);
});

test('T5-11 · Route responds 403 no-api-key via β MissingEnrichmentKeyError branch (post-γ SWAP)', () => {
  assert.match(ROUTE_ENRICH, /error:\s*['"]no-api-key['"]/);
  assert.match(ROUTE_ENRICH, /status:\s*403/);
  assert.match(ROUTE_ENRICH, /instanceof MissingEnrichmentKeyError/);
});

test('T5-12 · Route passes scope from ?scope=full query (default traffic)', () => {
  assert.match(ROUTE_ENRICH, /url\.searchParams\.get\(['"]scope['"]\)\s*===\s*['"]full['"]/);
});

test('T5-13 · Route maps ProviderError codes to HTTP: 402 insufficient_credits / 401 invalid_key / 429 rate_limit / 400 invalid_params', () => {
  assert.match(ROUTE_ENRICH, /err\.code\s*===\s*['"]insufficient_credits['"][\s\S]*?402/);
  assert.match(ROUTE_ENRICH, /['"]invalid_api_key['"][\s\S]*?['"]missing_api_key['"][\s\S]*?401/);
  assert.match(ROUTE_ENRICH, /['"]rate_limit_exceeded['"][\s\S]*?429/);
  assert.match(ROUTE_ENRICH, /['"]invalid_params['"][\s\S]*?400/);
});

test('T5-14 · SSE route enriched event has "visits" field (NOT monthlyVisits — D389 rename A11)', () => {
  assert.match(ROUTE_SSE, /send\(['"]enriched['"],\s*\{[\s\S]*?visits:\s*result\.traffic\?\.visits/);
  assert.doesNotMatch(ROUTE_SSE, /monthlyVisits:/);
});

test('T5-15 · SSE route enriched event includes provider field (allows γ to distinguish future providers)', () => {
  assert.match(ROUTE_SSE, /provider:\s*result\.provider/);
});

test('T5-16 · SSE route passes AbortSignal to enrichDomain (mid-batch cancel propagates through provider.fetch)', () => {
  assert.match(ROUTE_SSE, /enrichDomain\(domain,\s*\{[\s\S]*?signal:\s*abortSignal/);
});
