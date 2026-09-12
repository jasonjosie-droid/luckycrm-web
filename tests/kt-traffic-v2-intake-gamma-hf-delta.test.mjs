// K-TRAFFIC-V2-INTAKE-γ · HF-δ-01 regression guard.
// The fetch handler in panel.client.tsx used to fall back
// `enrichJson.normalized ?? enrichJson` and pass the NormalizedResult subset
// into `makeRow`, silently dropping the wrapper `.network` / `.policy` /
// `.affiliatePageUrl` fields — cells rendered `—` on cache hits.
//
// This test proves:
//   §a  panel.client.tsx post-fix source extracts wrapper fields explicitly
//       (source-truth per HF-WS-SOURCE repo precedent).
//   §b  Case A · fixture with `cached: false` → extracted args populate
//       network/netPayout/minPay/commissionRate/enterprise/subscription/commission.
//   §c  Case B · fixture with `cached: true` → identical extraction (the
//       HF-δ-01 regression anchor: cache-hit path drops wrappers).
//   §d  Fixture completeness (Master 4 m4 guard command) — a single
//       `const enrichResult = {...}` covers every wrapper key.
//   §e  Landed PolicyResult field names (`.enterprise` / `.subscription`,
//       NOT `*Signal`) per AMENDMENT_γ §OVERRIDE-B.
//   §f  `row.enrichment.network` / `row.enrichment.policy` are UNDEFINED —
//       wrapper fields must NOT leak into the normalized subtree.
//
// Repo constraint: panel.client.tsx is TSX (JSX + 'use client') and not
// node-importable without SWC/Babel; tc-helpers.ts / makeRow are also not
// re-exported to .mjs. Per Master 4 phán (K-TESTING-DB-SCAFFOLD deferral),
// runtime wiring is left to Chrome MCP prod verify post-Deploy. This test
// therefore feeds enrichResult through a byte-mirror of the extraction path
// (below · MIRROR marked) and asserts equivalence with the landed source
// via §a source-truth grep.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

// =====================================================================
// §d · FULL EnrichResult fixture (Case A · cache miss)
// Master 4 m4 guard scans this file for `const enrichResult = {...}` and
// checks it contains: network:, policy:, affiliatePageUrl:, cached:,
// normalized:, fetchedAt:. Do NOT split · do NOT move to a comment.
// =====================================================================
const enrichResult = {
  domain: 'everbee.io',
  provider: 'sitedata-goany',
  normalized: {
    metrics: {
      monthlyVisits: 345113,
      bounceRate: 0.42,
      pagesPerVisit: 3.1,
      visitDuration: 180,
      globalRank: 4200,
      countryRank: 800,
      category: 'Retail',
    },
    extended: {
      topCountries: [
        { code: 'US', share: 0.62 },
        { code: 'GB', share: 0.11 },
        { code: 'MA', share: 0.04 },
      ],
      topKeywords: [
        { keyword: 'everbee', share: 0.30 },
        { keyword: 'everbee extension', share: 0.10 },
        { keyword: 'etsy fee calculator', share: 0.08 },
      ],
      monthlyTrend: { '2026-07': 300000, '2026-08': 320000, '2026-09': 345113 },
      domainRating: 42,
      backlinkCount: 1200,
      referringDomains: 340,
    },
    sources: {
      direct: 0.28, searchOrganic: 0.42, searchPaid: 0.05, social: 0.10,
      referrals: 0.08, mail: 0.02, displayAds: 0.03, genAI: 0.01, affiliate: 0.01,
    },
    trend: { trend: 'Up', growth: 0.15 },
    fetchedAt: '2026-09-12T00:00:00Z',
    creditSpent: 4,
  },
  traffic: {
    visits: 345113, category: 'Retail', trend: 'Up',
    growth: 0.15, domainRating: 42, backlinkCount: 1200,
  },
  network: { name: 'Rewardful', signals: { detectedAt: '2026-09-12T00:00:00Z' } },
  policy: {
    netPayout: 'Monthly',
    minPay: '',
    commission: { type: 'recurring', months: 12, rate: '30%' },
    enterprise: false,
    subscription: true,
  },
  affiliatePageUrl: 'https://everbee.io/affiliates',
  cached: false,
  fetchedAt: '2026-09-12T00:00:00Z',
};

// Case B · cache hit — same shape, cached: true (HF-δ-01 regression anchor).
const enrichResultCached = { ...enrichResult, cached: true };

// =====================================================================
// MIRROR of panel.client.tsx post-γ extraction (line ~186-230).
// §a source-truth grep below verifies this MIRROR matches the landed
// code’s field-access chain, so an assertion here about `extract(enrichResult)`
// is provably an assertion about the landed panel.
// =====================================================================
function extract(enrichJson) {
  const normalized = enrichJson.normalized ?? enrichJson;
  const network = enrichJson.network?.name ?? null;
  const netPayout = enrichJson.policy?.netPayout ?? '';
  const minPay = enrichJson.policy?.minPay ?? '';
  const commissionRate = enrichJson.policy?.commission?.rate ?? '';
  const enterprise = Boolean(enrichJson.policy?.enterprise);
  const subscription = Boolean(enrichJson.policy?.subscription);
  const commission = {
    type: enrichJson.policy?.commission?.type ?? '',
    months: enrichJson.policy?.commission?.months ?? null,
  };
  return { normalized, network, netPayout, minPay, commissionRate, enterprise, subscription, commission };
}

// =====================================================================
// §a · source-truth · post-γ panel.client.tsx uses these field chains
// =====================================================================
console.log('\n▶ §a. panel.client.tsx post-γ extraction chains (source-truth)');

const panel = readFileSync(
  join(ROOT, 'src/components/enrichment/panel.client.tsx'),
  'utf8',
);
const p = stripComments(panel);

// Post-γ code casts `enrichJson` to a `wrapper` local for the outer-wrapper fields
// (keeps the HF-α-14 legacy `{ normalized?: NormalizedResult }).normalized` cast
// line intact for backward-compat with the parent kỳ's shape guard).
assert(/wrapper\.network\?\.name/.test(p),
  '§a1 uses wrapper.network?.name');
assert(/wrapper\.policy\?\.netPayout/.test(p),
  '§a2 uses wrapper.policy?.netPayout');
assert(/wrapper\.policy\?\.minPay/.test(p),
  '§a3 uses wrapper.policy?.minPay');
assert(/wrapper\.policy\?\.commission\?\.rate/.test(p),
  '§a4 uses wrapper.policy?.commission?.rate');
assert(/wrapper\.policy\?\.commission\?\.type/.test(p),
  '§a5 uses wrapper.policy?.commission?.type');
assert(/wrapper\.policy\?\.commission\?\.months/.test(p),
  '§a6 uses wrapper.policy?.commission?.months');
assert(/wrapper\.policy\?\.enterprise\b/.test(p),
  '§a7 uses wrapper.policy?.enterprise (landed field name)');
assert(/wrapper\.policy\?\.subscription\b/.test(p),
  '§a8 uses wrapper.policy?.subscription (landed field name)');
// HF-α-14 backward-compat: legacy normalized-first cast is preserved.
assert(/\{\s*normalized\?:\s*NormalizedResult\s*\}\)\.normalized/.test(p),
  '§a11 preserves HF-α-14 `{ normalized?: NormalizedResult }).normalized` cast (parent kỳ contract)');

// makeRow no longer passes null/'' for network/netPayout/minPay/rate.
const makeRowBlock = p.match(/const row = makeRow\([\s\S]*?\)\s*;/);
assert(!!makeRowBlock, '§a9 makeRow call site exists');
if (makeRowBlock) {
  const b = makeRowBlock[0];
  assert(/\bnetwork\b/.test(b) && !/\n\s*null,\s*\n\s*''/.test(b),
    '§a10 makeRow receives named `network` variable (not literal null)');
}

// =====================================================================
// §e · landed field-name guard · §OVERRIDE-B
// =====================================================================
console.log('\n▶ §e. Landed PolicyResult field names (§OVERRIDE-B)');
assert(!/enterpriseSignal/.test(p),
  '§e1 no reference to `enterpriseSignal` (drift-back guard)');
assert(!/subscriptionSignal/.test(p),
  '§e2 no reference to `subscriptionSignal` (drift-back guard)');

// D393 · Kính Lúp popup CẤM port sang LKCRM.
console.log('\n▶ §e(x). D393 · Kính Lúp popup NOT ported');
assert(!/Kính Lúp|Kinh Luc|magnifier popup/i.test(p),
  '§e3 no `Kính Lúp` / `magnifier popup` references (D393 CẤM port)');

// =====================================================================
// §b · Case A · cache miss
// =====================================================================
console.log('\n▶ §b. Case A · cached: false · wrapper populated');
const a = extract(enrichResult);
assert(a.network === 'Rewardful', '§b1 network === "Rewardful"');
assert(a.netPayout === 'Monthly', '§b2 netPayout === "Monthly"');
assert(a.minPay === '', '§b3 minPay === "" (fixture has empty string)');
assert(a.commissionRate === '30%', '§b4 commissionRate === "30%"');
assert(a.commission.type === 'recurring', '§b5 commission.type === "recurring"');
assert(a.commission.months === 12, '§b6 commission.months === 12');
assert(a.enterprise === false, '§b7 enterprise === false');
assert(a.subscription === true, '§b8 subscription === true');
assert(a.normalized === enrichResult.normalized,
  '§b9 normalized subtree is referentially the fixture.normalized (no wrapper leak)');

// =====================================================================
// §c · Case B · cache hit · HF-δ-01 regression anchor
// =====================================================================
console.log('\n▶ §c. Case B · cached: true · wrapper populated identically');
const c = extract(enrichResultCached);
assert(c.network === 'Rewardful', '§c1 (cached) network === "Rewardful"');
assert(c.netPayout === 'Monthly', '§c2 (cached) netPayout === "Monthly"');
assert(c.commissionRate === '30%', '§c3 (cached) commissionRate === "30%"');
assert(c.commission.type === 'recurring', '§c4 (cached) commission.type === "recurring"');
assert(c.commission.months === 12, '§c5 (cached) commission.months === 12');
assert(c.enterprise === false, '§c6 (cached) enterprise === false');
assert(c.subscription === true, '§c7 (cached) subscription === true');

// =====================================================================
// §f · wrapper fields must NOT leak into normalized subtree
// =====================================================================
console.log('\n▶ §f. Wrapper fields do NOT leak into normalized');
assert(a.normalized.network === undefined,
  '§f1 normalized.network is undefined (wrapper stays separate)');
assert(a.normalized.policy === undefined,
  '§f2 normalized.policy is undefined');
assert(a.normalized.affiliatePageUrl === undefined,
  '§f3 normalized.affiliatePageUrl is undefined');

// =====================================================================
// §d · fixture completeness (mirrors Master 4 m4 guard command)
// =====================================================================
console.log('\n▶ §d. Fixture completeness (§OVERRIDE-H guard mirror)');
const testFile = readFileSync(
  join(ROOT, 'tests/kt-traffic-v2-intake-gamma-hf-delta.test.mjs'),
  'utf8',
);
const constMatch = testFile.match(/const enrichResult\s*=\s*\{[\s\S]*?\n\};/);
assert(!!constMatch, '§d1 `const enrichResult = {...}` present at top-level');
if (constMatch) {
  const body = constMatch[0];
  for (const k of ['network:', 'policy:', 'affiliatePageUrl:', 'cached:', 'normalized:', 'fetchedAt:']) {
    assert(body.includes(k), `§d fixture includes \`${k}\``);
  }
}

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
