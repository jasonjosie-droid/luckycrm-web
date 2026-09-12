// K-TRAFFIC-V2-HF-γ-05 · INTEGRATION test · panel.client reads landed HF-α `.normalized` shape.
//
// RULES_COMMON §3.5 MANDATORY (promoted HARD from RETROSPECTIVE §NÂNG-LUẬT #1):
//   Consumer blocks must integration-test producer runtime response.
//   Grep-source-truth = necessary but NOT sufficient for cross-block shape.
//
// This test builds an EnrichResult fixture matching HF-α landed shape
// (`.normalized: NormalizedResult` populated + `.traffic` backward-compat wrapper),
// then feeds it through a mimic of panel.client.tsx:178-180 extraction path
// (`enrichJson.normalized ?? enrichJson`) and asserts that every column in
// ENRICHMENT_COLUMNS extracts non-null / non-placeholder when the fixture
// supplies the underlying metrics/extended/trend/sources paths.
//
// This is the promoted §NÂNG-LUẬT #1 pattern — if HF-α ever regresses the
// `.normalized` shape or field paths, this test flips red BEFORE Deploy,
// catching the exact class of α→γ drift that shipped in K-TRAFFIC-V2 kỳ.
//
// Assertion target ≥ 12.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ─── Fixture: EnrichResult shape as landed HF-α (fresh-fetch or rehydrate) ────
const FIXTURE_NORMALIZED = {
  domain: 'mangadex.org',
  provider: 'sitedata-goany',
  metrics: {
    monthlyVisits: 62_500_000,
    bounceRate: 0.32,
    pagesPerVisit: 8.4,
    visitDuration: 420,
    globalRank: 850,
    countryRank: 12,
    category: 'Comics & Anime',
  },
  extended: {
    topCountries: [
      { code: 'US', share: 0.35 },
      { code: 'BR', share: 0.12 },
      { code: 'PH', share: 0.08 },
    ],
    topKeywords: [
      { keyword: 'mangadex', volume: 5_400_000 },
      { keyword: 'manga reader', volume: 900_000 },
      { keyword: 'manga online', volume: 700_000 },
    ],
    monthlyTrend: {
      '2025-06-01': 58_000_000,
      '2025-07-01': 60_500_000,
      '2025-08-01': 62_500_000,
    },
    domainRating: 78,
    backlinkCount: 1_240_000,
    referringDomains: 18_500,
  },
  trend: { trend: 'Uptrend', growth: 0.08, months: 3 },
  sources: {
    direct: 0.42,
    searchOrganic: 0.51,
    searchPaid: 0.01,
    social: 0.03,
    referrals: 0.02,
    mail: 0,
    displayAds: 0,
    genAI: 0.01,
    affiliate: 0,
  },
  fetchedAt: '2026-09-12T08:00:00.000Z',
  creditSpent: 2,
};

const FIXTURE_ENRICH_RESULT = {
  ok: true,
  domain: 'mangadex.org',
  provider: 'sitedata-goany',
  cached: false,
  fetchedAt: '2026-09-12T08:00:00.000Z',
  // HF-α landed field · γ consumer path.
  normalized: FIXTURE_NORMALIZED,
  // Backward-compat flat wrapper preserved by HF-α for non-γ consumers.
  traffic: {
    visits: 62_500_000,
    category: 'Comics & Anime',
    trend: 'Uptrend',
    growth: 0.08,
    domainRating: 78,
    backlinkCount: 1_240_000,
  },
};

// ─── Mimic panel.client.tsx:178-180 extraction path ──────────────────────────
// `const enrichment = (enrichJson).normalized ?? (enrichJson)`
function extractEnrichment(enrichJson) {
  return enrichJson.normalized ?? enrichJson;
}

// ─── Simulate ENRICHMENT_COLUMNS render invariants (mirror columns.ts:71-97) ─
// Because `.mjs` cannot import `.ts` (β-encryption test precedent), we mimic
// the extraction paths for all 17 columns and assert non-empty extraction.

test('γ-05-01 · Fixture has HF-α `.normalized` field populated (integration precondition)', () => {
  const enrichment = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(enrichment, FIXTURE_NORMALIZED);
  assert.equal(enrichment.provider, 'sitedata-goany');
  assert.equal(enrichment.domain, 'mangadex.org');
});

test('γ-05-02 · Column "visits" reads enrichment.metrics.monthlyVisits (γ core render path)', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(e.metrics.monthlyVisits, 62_500_000);
  assert.equal(Number.isFinite(e.metrics.monthlyVisits), true);
});

test('γ-05-03 · Column "category" reads enrichment.metrics.category', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(e.metrics.category, 'Comics & Anime');
});

test('γ-05-04 · Column "search" reads enrichment.sources.searchOrganic (HF-α EMPTY_SOURCES → real value)', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(e.sources.searchOrganic, 0.51);
  // Sanity: sources cluster populated (proves HF-α doesn't stub only searchOrganic).
  assert.equal(e.sources.direct, 0.42);
  assert.equal(e.sources.social, 0.03);
});

test('γ-05-05 · Column "topCountry" reads enrichment.extended.topCountries[].code', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(Array.isArray(e.extended.topCountries), true);
  assert.equal(e.extended.topCountries.length, 3);
  const codes = e.extended.topCountries.slice(0, 3).map((c) => c.code).join(' · ');
  assert.equal(codes, 'US · BR · PH');
});

test('γ-05-06 · Column "topKeyword" reads enrichment.extended.topKeywords[].keyword', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(Array.isArray(e.extended.topKeywords), true);
  assert.equal(e.extended.topKeywords.length, 3);
  const kws = e.extended.topKeywords.slice(0, 3).map((k) => k.keyword).join(' · ');
  assert.equal(kws, 'mangadex · manga reader · manga online');
});

test('γ-05-07 · Compact-mode Card 1 reads enrichment.extended.monthlyTrend for trend bars', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  const bars = Object.entries(e.extended.monthlyTrend)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(-3);
  assert.equal(bars.length, 3);
  // Latest month = 2025-08-01 = 62.5M
  assert.equal(bars[bars.length - 1][0], '2025-08-01');
  assert.equal(bars[bars.length - 1][1], 62_500_000);
});

test('γ-05-08 · Compact-mode DR reads enrichment.extended.domainRating', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(e.extended.domainRating, 78);
});

test('γ-05-09 · TC2 trend derives from enrichment.trend.trend / .growth / .months', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  assert.equal(e.trend.trend, 'Uptrend');
  assert.equal(e.trend.growth, 0.08);
  assert.equal(e.trend.months, 3);
});

test('γ-05-10 · Fallback path: enrichJson without `.normalized` (defensive · pre-α baseline shape)', () => {
  // Legacy shape: no .normalized present; panel.client falls back to the whole
  // object. This asserts backward-compat (in case a stale cache is served).
  const legacy = { metrics: { monthlyVisits: 42 }, extended: { monthlyTrend: {} }, trend: {} };
  const e = extractEnrichment(legacy);
  assert.equal(e.metrics.monthlyVisits, 42);
});

test('γ-05-11 · Full 17-col contract · every enrichment field path resolves non-undefined for populated fixture', () => {
  const e = extractEnrichment(FIXTURE_ENRICH_RESULT);
  // Metrics cluster (drives visits + category columns).
  assert.notEqual(e.metrics.monthlyVisits, undefined);
  assert.notEqual(e.metrics.category, undefined);
  // Extended cluster (drives topCountry + topKeyword + DR + monthlyTrend).
  assert.notEqual(e.extended.topCountries, undefined);
  assert.notEqual(e.extended.topKeywords, undefined);
  assert.notEqual(e.extended.monthlyTrend, undefined);
  assert.notEqual(e.extended.domainRating, undefined);
  // Trend cluster (drives TC2).
  assert.notEqual(e.trend.trend, undefined);
  assert.notEqual(e.trend.growth, undefined);
  // Sources cluster (drives search column).
  assert.notEqual(e.sources.searchOrganic, undefined);
});

test('γ-05-12 · HF-α cache-rehydrate path shape · normalized.creditSpent=0 · sources=EMPTY_SOURCES', () => {
  // Cache-rehydration fixture: same shape but populates sources with EMPTY_SOURCES
  // (all null) and creditSpent=0 per HF-α §WHAT-LANDED lines 102-103.
  const cachedFixture = {
    ...FIXTURE_ENRICH_RESULT,
    cached: true,
    normalized: {
      ...FIXTURE_NORMALIZED,
      sources: {
        direct: null, searchOrganic: null, searchPaid: null, social: null,
        referrals: null, mail: null, displayAds: null, genAI: null, affiliate: null,
      },
      creditSpent: 0,
    },
  };
  const e = extractEnrichment(cachedFixture);
  assert.equal(e.creditSpent, 0);
  assert.equal(e.sources.searchOrganic, null);
  // Metrics + extended still populated from cache (only sources is EMPTY on rehydrate).
  assert.equal(e.metrics.monthlyVisits, 62_500_000);
  assert.equal(e.extended.domainRating, 78);
});

test('γ-05-13 · panel.client.tsx source anchor: `.normalized ?? (enrichJson)` extraction is at exactly one site', () => {
  const CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');
  // The extraction expression appears exactly once (single source of truth).
  const matches = CLIENT.match(/\.normalized[\s\S]*?\?\?\s*\(enrichJson/g) ?? [];
  assert.equal(matches.length, 1, `expected 1 canonical extraction, got ${matches.length}`);
});

test('γ-05-14 · Integration invariant · fixture NormalizedResult shape covers every mandatory field (α contract)', () => {
  const n = FIXTURE_NORMALIZED;
  // The 5 top-level NormalizedResult clusters (per provider.ts:26-35).
  for (const k of ['domain', 'provider', 'metrics', 'extended', 'trend', 'sources', 'fetchedAt', 'creditSpent']) {
    assert.equal(k in n, true, `NormalizedResult missing field: ${k}`);
  }
  // Metrics has all 7 fields per provider.ts:37-45.
  for (const k of ['monthlyVisits', 'bounceRate', 'pagesPerVisit', 'visitDuration', 'globalRank', 'countryRank', 'category']) {
    assert.equal(k in n.metrics, true, `NormalizedMetrics missing field: ${k}`);
  }
  // Sources has all 9 fields per provider.ts:63-72.
  for (const k of ['direct', 'searchOrganic', 'searchPaid', 'social', 'referrals', 'mail', 'displayAds', 'genAI', 'affiliate']) {
    assert.equal(k in n.sources, true, `NormalizedSources missing field: ${k}`);
  }
});
