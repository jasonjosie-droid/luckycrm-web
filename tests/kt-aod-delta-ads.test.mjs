// kt-aod-delta-ads (K-AOD-δ · 2026-09-14 · Master 3 · D398 · D405 · D406 ·
// §3-REV-M3.2/M3.3 · source-truth guards for AdsTab spec-parity — Affiliate
// Profile table (7 th) + Campaigns table (14 th) + Export label + Path C
// legacy-parentOfferId query + per-campaign Total Pay/Bonus interim dash +
// zero inline hex).
//
// Every assertion reads a LIVE file at test time (feedback_test_guard_reads_source
// HARD). RED→GREEN proof (cycled 2026-09-14 by w-aod-d on the 7-th assertion:
// removed one <th> from AdsTab.tsx Affiliate Profile table → RED · restored →
// GREEN — see SHIP §Tests).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ADS_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'AdsTab.tsx');
const COMM_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CommissionTab.tsx');
const COMM_FORM = join(ROOT, 'src', 'components', 'commission', 'CommissionEntryForm.tsx');
const ADD_REF = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'AddRefLinkDialog.tsx');
const SKIN_CSS = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css');

const read = (p) => readFileSync(p, 'utf8');
// Strip block + line comments so anchors inside comments don't false-positive
// assertions such as "no inline hex" or "single Total Pay literal".
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

// Normalize <th> text: strip HTML tags, expand `{MONEY_LABELS.<key>.label}` JSX
// expressions to their canonical string (D272 registry lookup — kt-label-registry
// forbids literals for the 3 aggregate money labels).
const MONEY_LABEL_EXPANSIONS = {
  'totalPay': 'Total Pay',
  'totalBonus': 'Total Bonus',
  'totalAds': 'Total Ads',
};
function normalizeThText(html) {
  let text = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  text = text.replace(/\{\s*MONEY_LABELS\.(\w+)\.label\s*\}/g, (_, key) => {
    return MONEY_LABEL_EXPANSIONS[key] ?? `{MONEY_LABELS.${key}.label}`;
  });
  return text;
}

test('AdsTab · Affiliate Profile table renders EXACTLY 7 <th> in spec order', () => {
  const src = stripComments(read(ADS_TAB));
  const affSectionMatch = src.match(/aod-table--affprof[\s\S]*?<\/table>/);
  assert.ok(affSectionMatch, 'expected .aod-table--affprof table in AdsTab');
  const affSection = affSectionMatch[0];
  const thTags = affSection.match(/<th\b/g) ?? [];
  assert.equal(thTags.length, 7, `AdsTab Affiliate Profile table expects 7 <th> (spec:516-522) — got ${thTags.length}`);
  const orderExpected = ['Profile code', 'Link ref', 'CID', 'Total Pay', 'Total Bonus', 'Total Ads', 'STAFF'];
  const cellsSeen = affSection.match(/<th[^>]*>([\s\S]*?)<\/th>/g) ?? [];
  const labels = cellsSeen.map(normalizeThText);
  assert.deepEqual(labels, orderExpected, `AdsTab Affiliate Profile th order mismatch — got ${JSON.stringify(labels)}`);
});

test('AdsTab · Campaigns table renders EXACTLY 14 <th> in spec order', () => {
  const src = stripComments(read(ADS_TAB));
  const campSectionMatch = src.match(/aod-table--campaigns[\s\S]*?<\/table>/);
  assert.ok(campSectionMatch, 'expected .aod-table--campaigns table in AdsTab');
  const campSection = campSectionMatch[0];
  const thTags = campSection.match(/<th\b/g) ?? [];
  assert.equal(thTags.length, 14, `AdsTab Campaigns table expects 14 <th> (spec:560-573) — got ${thTags.length}`);
  const orderExpected = [
    'CID', 'Profile Code', 'Link Ref', 'Campaign', 'GPM Profile',
    'Impr', 'Clicks', 'CTR', 'Total Pay', 'Total Bonus', 'Total Ads',
    'Avg.CPC', 'Staff', 'Updated',
  ];
  const cellsSeen = campSection.match(/<th[^>]*>([\s\S]*?)<\/th>/g) ?? [];
  const labels = cellsSeen.map(normalizeThText);
  assert.deepEqual(labels, orderExpected, `AdsTab Campaigns th order mismatch — got ${JSON.stringify(labels)}`);
});

test('AdsTab · Export button uses "Export XLSX" label + `/api/export/campaigns` href (D406 · luật 22)', () => {
  const src = stripComments(read(ADS_TAB));
  assert.match(src, /href="\/api\/export\/campaigns"/, 'expected href="/api/export/campaigns" (luật 22 · endpoint stays until K-EXPORT-XLSX kỳ 4)');
  assert.match(src, /Export XLSX/, 'expected label "Export XLSX" per D406 (label lands 14/09 · endpoint change queued kỳ 4)');
  assert.doesNotMatch(src, /Export CSV/, 'AdsTab must NOT ship the pre-D406 "Export CSV" label (Q-AOD-08 phán D406)');
});

test('AdsTab · Per-campaign Total Pay/Bonus resolved via pure helper, no inline allocation (D452 · kỳ 5 K-CAMPAIGN-PAY)', () => {
  const src = read(ADS_TAB);
  const codeOnly = stripComments(src);
  // D405 still holds: AdsTab must NOT compute per-campaign money inline — all
  // allocation lives in the pure resolver (src/lib/campaign-pay/resolve.mjs).
  assert.doesNotMatch(codeOnly, /totalPay\s*[+\-*/]/, 'AdsTab body must NOT compute per-campaign totalPay math (D405 forbids allocation)');
  assert.doesNotMatch(codeOnly, /totalBonus\s*[+\-*/]/, 'AdsTab body must NOT compute per-campaign totalBonus math (D405 forbids allocation)');
  // D452: math delegated to the pure resolver (one source · ARCH §7 THỪA KẾ) —
  // real number only on a CID's sole ENABLED campaign, else '—'; never pro-rata.
  assert.match(codeOnly, /resolveCampaignPayByCampaign\s*\(/, 'AdsTab resolves per-campaign pay via the pure helper (D452 · no inline allocation)');
  assert.match(src, /from\s+'@\/lib\/campaign-pay\/resolve\.mjs'/, 'AdsTab imports the resolver from src/lib (ARCH §5 · D451 pure value into RSC)');
  // Render: Total Pay via fmtUsdOrDash(null→'—'); Total Bonus dashes null OR
  // negative via bonusIsDash (D217/D218), else the real $ number.
  assert.match(codeOnly, /fmtUsdOrDash\(c\.totalPayUsd\)/, 'Total Pay cell renders fmtUsdOrDash(c.totalPayUsd)');
  assert.match(codeOnly, /bonusIsDash\(c\.totalBonusUsd\)/, 'Total Bonus cell dashes null/negative via bonusIsDash');
  // The interim always-dash marker (aod-td--dash) is retired now that real
  // numbers can render (kỳ-4 placeholder replaced).
  assert.doesNotMatch(src, /aod-td--dash/, 'interim aod-td--dash placeholder removed (kỳ 5 renders real per-CID numbers)');
});

test('AdsTab · Query joins CID → Ref via legacy `affiliateOfferId` col (§3-REV-M3.3 · Path C)', () => {
  const src = stripComments(read(ADS_TAB));
  assert.match(src, /affiliateOfferId:\s*offerId/, 'expected loadCampaignsFull to use legacy `affiliateOfferId` scope at M2');
  assert.match(src, /parentOfferId:\s*offerId/, 'expected refs query to still use parentOfferId filter (Path C · kỳ 5 owns migration)');
});

test('AdsTab · fetchCockpitData reused for money cols (+1 cached loader · §6-VẾ vế ⑥)', () => {
  const src = stripComments(read(ADS_TAB));
  assert.match(src, /import\s*\{\s*fetchCockpitData\s*\}\s*from\s*['"]@\/lib\/cockpit\/fetch-data['"]/, 'expected `import { fetchCockpitData }` from `@/lib/cockpit/fetch-data`');
  assert.match(src, /fetchCockpitData\(session,\s*\{[\s\S]*?offerId,[\s\S]*?refId:\s*null[\s\S]*?\}\)/, 'expected fetchCockpitData(session, { offerId, refId: null, timeframe }) call');
});

test('AdsTab · AddRefLinkDialog wired for "+ Thêm ref" LIVE (§3-REV-M3.2)', () => {
  const src = stripComments(read(ADS_TAB));
  assert.match(src, /import\s+AddRefLinkDialog\s+from\s+['"]\.\/AddRefLinkDialog['"]/, 'expected default import of AddRefLinkDialog sibling');
  assert.match(src, /<AddRefLinkDialog\b/, 'expected <AddRefLinkDialog … /> mount inside AdsTab');
});

test('AddRefLinkDialog · POST target is /api/participations/[id]/links (endpoint landed at M1 · D403)', () => {
  const src = stripComments(read(ADD_REF));
  assert.match(src, /`\/api\/participations\/\$\{participationId\}\/links`/, 'expected POST target `/api/participations/${participationId}/links`');
  assert.match(src, /method:\s*['"]POST['"]/, 'expected POST method');
  assert.match(src, /router\.refresh\(\)/, 'expected router.refresh() after successful POST (§3-REV-M3.2)');
});

test('AdsTab · zero inline hex/rgba in TSX (theme-guard · §6-VẾ vế ② · D398)', () => {
  const src = stripComments(read(ADS_TAB));
  // Match `#[0-9a-f]{3,6}` and `rgb(` / `rgba(` literals that would live in
  // TSX (strings / props / style attributes). Chip labels using MSIcon names
  // like "add" are text content and don't match.
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b/, 'AdsTab must not embed inline #hex — use --aod-* tokens or aod-* class families');
  assert.doesNotMatch(src, /\brgba?\(/, 'AdsTab must not embed inline rgb/rgba() — use tokens (§6-VẾ vế ②)');
});

test('CSS · δ marker present and δ appends land under it', () => {
  const css = read(SKIN_CSS);
  // Post-chain-merge-collapse (14/09 · Master 3 UNION): ε renamed the marker
  // to `/* ═══ δ · ads + commission appends below (ref table · comm form
  // variant) ═══ */`. Match the semantic prefix "δ · ads + commission".
  assert.match(css, /═══ δ · ads \+ commission[^═]*═══/, 'expected δ marker with "ads + commission" semantic (post-ε rename · post-collapse)');
  const deltaIdx = css.search(/═══ δ · ads \+ commission[^═]*═══/);
  assert.ok(deltaIdx > 0, 'δ marker must be findable');
  const afterMarker = css.slice(deltaIdx);
  const ruleCount = (afterMarker.match(/^\.aod-/gm) ?? []).length;
  assert.ok(ruleCount > 20, `δ CSS block should contain plenty of .aod-* rules — got ${ruleCount}`);
});

// (h) HF-1 · X-11c title tooltip audit (Jason 14/09 offer-16 prod audit)
// UI_LAW X-11c HARD: user-visible copy (title tooltips · placeholders · empty-
// state text · labels) MUST NOT leak D-record numbers · block codes (K-AOD-δ /
// K4a-REMIND / K-CAMPAIGN-PAY etc.) · schema field paths (participation.network
// Account.payoutMethod · assignedEmployeeId etc.) · "Path A/B/C" internal
// references. Authorship-agnostic per Master 3 phán 14/09 · applies to inherited
// legacy tooltips (e.g. CommissionEntryForm default variant K4a-REMIND) as well
// as δ-introduced ones. Sibling audit: β HF-4 fixed `<code>assignedEmployeeId
// </code>` STAFF empty-state leak.
test('δ TSX · X-11c title tooltip audit · no D-ids / K-codes / schema field paths / Path refs in user-visible tooltips', () => {
  const deltaJsx = [read(ADS_TAB), read(COMM_TAB), read(COMM_FORM)].join('\n');
  const titles = [...deltaJsx.matchAll(/title=["`]([^"`]+)["`]/g)].map((m) => m[1]);
  assert.ok(titles.length > 0, 'expected at least one title="…" tooltip in δ TSX (audit scope non-empty)');
  for (const t of titles) {
    assert.ok(!/\bD\d{2,4}\b/.test(t), `(h-1) title tooltip has no D-record numbers: ${t.slice(0, 80)}`);
    assert.ok(!/\bK\d+[a-zA-Z_-]*\b/.test(t), `(h-2) title tooltip has no K-block codes (K4a-REMIND · K3b · K7b …): ${t.slice(0, 80)}`);
    assert.ok(!/\bK-[A-Z0-9-]+\b/.test(t), `(h-2b) title tooltip has no K-BIG-BLOCK codes (K-CAMPAIGN-PAY · K-MONEY-GRAIN · K-EXPORT-XLSX …): ${t.slice(0, 80)}`);
    assert.ok(!/Path\s+[A-Z]\b/.test(t), `(h-3) title tooltip has no "Path A/B/C" internal references: ${t.slice(0, 80)}`);
    assert.ok(!/(participation|network|refLink|childOffer|assignedEmployee)Id?\b/.test(t), `(h-4) title tooltip has no schema field paths: ${t.slice(0, 80)}`);
    assert.ok(!/[A-Z][a-z]+\.[a-z][a-zA-Z]+\.[a-z][a-zA-Z]+/.test(t), `(h-5) title tooltip has no dot-path schema navigation like \`Object.field.subfield\`: ${t.slice(0, 80)}`);
    // (h-6) UI_LAW rule references (X-01 · X-07 · X-11c etc.) — internal doc
    // codes belong in comments not user-visible tooltip prose.
    assert.ok(!/\bX-\d+[a-z]*\b/.test(t), `(h-6) title tooltip has no UI_LAW rule references (X-01 · X-07 · X-11c …): ${t.slice(0, 80)}`);
  }
});
