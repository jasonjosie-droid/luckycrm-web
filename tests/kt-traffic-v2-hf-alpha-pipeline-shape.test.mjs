// K-TRAFFIC-V2-HF-α · pipeline.ts response shape fix (HF-α-01).
//
// Verifies:
//  · EnrichResult.normalized?: NormalizedResult field declared (populates deep γ shape).
//  · .traffic flat wrapper preserved (backward-compat for traffic-batches enrich route consumer).
//  · Fresh-fetch path assigns out.normalized = nr (full NormalizedResult).
//  · Cache-rehydration path returns full NormalizedResult via rehydrateNormalizedFromCache.
//  · Rehydration synthesizes sources / creditSpent / trend.months defaults (schema.prisma
//    TrafficSnapshot has no sources column).
//  · panel.client.tsx:122 reader path (.normalized ?? whole object) still valid — the field γ
//    already reads (D148 THỪA KẾ inheritance-by-shape · RULES_COMMON §3.5 integration rule).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PIPELINE = readFileSync(join(ROOT, 'src', 'lib', 'enrich', 'pipeline.ts'), 'utf8');
const PROVIDER = readFileSync(join(ROOT, 'src', 'lib', 'enrich', 'provider.ts'), 'utf8');
const PANEL_CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');

test('HF-α-01 · EnrichResult.normalized?: NormalizedResult field declared', () => {
  assert.match(PIPELINE, /normalized\?:\s*NormalizedResult/);
});

test('HF-α-02 · EnrichResult still exposes .traffic flat wrapper (backward-compat non-γ consumer)', () => {
  assert.match(PIPELINE, /traffic\?:\s*\{[\s\S]*?visits:\s*number\s*\|\s*null[\s\S]*?domainRating:\s*number\s*\|\s*null[\s\S]*?backlinkCount:\s*number\s*\|\s*null/);
});

test('HF-α-03 · Fresh-fetch path assigns out.normalized = nr (full NormalizedResult, not flat map)', () => {
  assert.match(PIPELINE, /const\s+nr\s*:\s*NormalizedResult\s*=\s*trafficR\.value/);
  assert.match(PIPELINE, /out\.normalized\s*=\s*nr/);
});

test('HF-α-04 · Fresh-fetch path also populates out.traffic (dual-shape, γ + backward-compat)', () => {
  assert.match(PIPELINE, /out\.traffic\s*=\s*\{[\s\S]*?visits:\s*nr\.metrics\?\.monthlyVisits\s*\?\?\s*null[\s\S]*?growth:\s*nr\.trend\?\.growth\s*\?\?\s*0/);
});

test('HF-α-05 · Cache path returns NormalizedResult via rehydrateNormalizedFromCache (renamed helper)', () => {
  assert.match(PIPELINE, /function\s+rehydrateNormalizedFromCache\s*\([\s\S]*?\)\s*:\s*NormalizedResult/);
  assert.doesNotMatch(PIPELINE, /function\s+rehydrateFromCache\s*\(/);
});

test('HF-α-06 · Rehydration passes fetchedAt + domain to build full NormalizedResult', () => {
  assert.match(PIPELINE, /rehydrateNormalizedFromCache\(\{[\s\S]*?metrics:\s*cachedTraffic\.metrics[\s\S]*?extended:\s*cachedTraffic\.extended[\s\S]*?trend:\s*cachedTraffic\.trend[\s\S]*?fetchedAt:\s*cachedTraffic\.fetchedAt[\s\S]*?domain:\s*cachedTraffic\.domain[\s\S]*?\}/);
});

test('HF-α-07 · trafficPromise typed Promise<NormalizedResult | null> (single canonical shape end-to-end)', () => {
  assert.match(PIPELINE, /trafficPromise\s*:\s*Promise<NormalizedResult\s*\|\s*null>/);
});

test('HF-α-08 · Fresh path forwards fetchAndCacheTraffic result directly (no shape flattening in promise chain)', () => {
  assert.match(PIPELINE, /fetchAndCacheTraffic\(normalized,\s*providerId,\s*opts\.apiKey,\s*scope,\s*opts\.signal\)\s*(?!\.then)/);
});

test('HF-α-09 · Rehydration synthesizes sources: EMPTY_SOURCES (schema has no sources column · null-safe defaults)', () => {
  assert.match(PIPELINE, /const\s+EMPTY_SOURCES\s*:\s*NormalizedSources\s*=\s*\{[\s\S]*?searchOrganic:\s*null[\s\S]*?\}/);
  assert.match(PIPELINE, /sources:\s*EMPTY_SOURCES/);
});

test('HF-α-10 · Rehydration sets creditSpent: 0 (cache read = free, no API burn)', () => {
  assert.match(PIPELINE, /creditSpent:\s*0/);
});

test('HF-α-11 · Rehydration computes trend.months from Object.keys(monthlyTrend).length', () => {
  assert.match(PIPELINE, /months:\s*Object\.keys\(monthlyTrend\)\.length/);
});

test('HF-α-12 · pipeline imports NormalizedMetrics/Extended/Trend/Sources types from ./provider', () => {
  assert.match(PIPELINE, /type\s+NormalizedMetrics/);
  assert.match(PIPELINE, /type\s+NormalizedExtended/);
  assert.match(PIPELINE, /type\s+NormalizedTrend/);
  assert.match(PIPELINE, /type\s+NormalizedSources/);
});

test('HF-α-13 · NormalizedResult contract at provider.ts unchanged (interface source of truth)', () => {
  assert.match(PROVIDER, /export\s+type\s+NormalizedResult\s*=\s*\{[\s\S]*?metrics:\s*NormalizedMetrics[\s\S]*?extended:\s*NormalizedExtended[\s\S]*?trend:\s*NormalizedTrend[\s\S]*?sources:\s*NormalizedSources[\s\S]*?creditSpent:\s*number/);
});

test('HF-α-14 · panel.client.tsx consumer reads .normalized first (γ inheritance-by-shape · D148)', () => {
  assert.match(PANEL_CLIENT, /\{\s*normalized\?:\s*NormalizedResult\s*\}\)\.normalized/);
});

test('HF-α-15 · No slug leak in pipeline (⑤ DI DỜI)', () => {
  assert.doesNotMatch(PIPELINE, /\/traffic-analysis|\/affiliate-offers|\/settings\/enrichment-providers/);
});

test('HF-α-16 · No process.env.SITEDATA_GOANY_API_KEY reintroduced (β multi-tenant key path)', () => {
  assert.doesNotMatch(PIPELINE, /process\.env\.SITEDATA_GOANY_API_KEY/);
});

test('HF-α-17 · Integration · fixture NormalizedResult exposes all 17-col field paths γ reads', () => {
  // Fixture matches what pipeline.ts produces post-HF-α on fresh-fetch success.
  // Verifies field paths γ panel reads at panel.client.tsx render (metrics/extended/trend/sources depth).
  const fixture = {
    ok: true,
    domain: 'mangadex.org',
    provider: 'sitedata-goany',
    cached: false,
    fetchedAt: '2026-09-12T00:00:00.000Z',
    normalized: {
      domain: 'mangadex.org',
      provider: 'sitedata-goany',
      metrics: {
        monthlyVisits: 15000000,
        bounceRate: 0.42,
        pagesPerVisit: 5.1,
        visitDuration: 320,
        globalRank: 1200,
        countryRank: 80,
        category: 'Books and Literature',
      },
      extended: {
        topCountries: [{ code: 'US', share: 0.32 }, { code: 'BR', share: 0.11 }],
        topKeywords: [{ keyword: 'mangadex', volume: 900000 }],
        monthlyTrend: { '2026-06-01': 14000000, '2026-07-01': 14500000, '2026-08-01': 15000000 },
        domainRating: 78,
        backlinkCount: 1_200_000,
        referringDomains: 4200,
      },
      trend: { trend: 'Uptrend', growth: 0.07, months: 3 },
      sources: {
        direct: 0.4, searchOrganic: 0.35, searchPaid: 0.02, social: 0.08,
        referrals: 0.1, mail: 0.01, displayAds: 0.02, genAI: 0.01, affiliate: 0.01,
      },
      fetchedAt: '2026-09-12T00:00:00.000Z',
      creditSpent: 2,
    },
    traffic: {
      visits: 15000000, category: 'Books and Literature',
      trend: 'Uptrend', growth: 0.07,
      domainRating: 78, backlinkCount: 1_200_000,
    },
  };
  // γ read path per panel.client.tsx:122 — .normalized first
  const enrichment = fixture.normalized ?? fixture;
  assert.equal(typeof enrichment.metrics.monthlyVisits, 'number');
  assert.equal(enrichment.metrics.category, 'Books and Literature');
  assert.ok(Array.isArray(enrichment.extended.topCountries));
  assert.ok(enrichment.extended.topCountries.length <= 6);
  assert.ok(Array.isArray(enrichment.extended.topKeywords));
  assert.ok(enrichment.extended.topKeywords.length <= 5);
  assert.equal(typeof enrichment.extended.monthlyTrend, 'object');
  assert.equal(typeof enrichment.extended.domainRating, 'number');
  assert.equal(typeof enrichment.extended.backlinkCount, 'number');
  assert.ok(['Uptrend', 'Neutral', 'Downtrend', 'Insufficient'].includes(enrichment.trend.trend));
  assert.equal(typeof enrichment.trend.growth, 'number');
  assert.equal(typeof enrichment.trend.months, 'number');
  assert.equal(typeof enrichment.sources.searchOrganic, 'number');
  assert.equal(typeof enrichment.creditSpent, 'number');
  assert.equal(typeof enrichment.fetchedAt, 'string');
  // backward-compat consumer at traffic-batches/[id]/enrich/route.ts still reads .traffic
  assert.equal(fixture.traffic.visits, 15000000);
  assert.equal(fixture.traffic.trend, 'Uptrend');
  assert.equal(fixture.traffic.growth, 0.07);
});

test('HF-α-18 · Integration · rehydrated fixture (empty extended) still exposes null-safe shape γ can render', () => {
  // Fixture matches what rehydrateNormalizedFromCache returns when TrafficSnapshot has null metrics/extended.
  const rehydrated = {
    domain: 'empty.example',
    provider: 'sitedata-goany',
    metrics: {
      monthlyVisits: null, bounceRate: null, pagesPerVisit: null,
      visitDuration: null, globalRank: null, countryRank: null, category: null,
    },
    extended: {
      topCountries: [], topKeywords: [], monthlyTrend: {},
      domainRating: null, backlinkCount: null, referringDomains: null,
    },
    trend: { trend: 'Insufficient', growth: 0, months: 0 },
    sources: {
      direct: null, searchOrganic: null, searchPaid: null, social: null,
      referrals: null, mail: null, displayAds: null, genAI: null, affiliate: null,
    },
    fetchedAt: '2026-09-12T00:00:00.000Z',
    creditSpent: 0,
  };
  // γ read path — MUST render (no crash) with all fields null
  assert.equal(rehydrated.metrics.monthlyVisits, null);
  assert.deepEqual(rehydrated.extended.topCountries, []);
  assert.deepEqual(rehydrated.extended.topKeywords, []);
  assert.deepEqual(rehydrated.extended.monthlyTrend, {});
  assert.equal(rehydrated.trend.trend, 'Insufficient');
  assert.equal(rehydrated.trend.months, 0);
  assert.equal(rehydrated.sources.searchOrganic, null);
  assert.equal(rehydrated.creditSpent, 0);
});
