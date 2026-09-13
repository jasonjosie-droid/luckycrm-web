// kt-aod-alpha-shell (K-AOD-α · 2026-09-13 · D398 · source-truth guards for
// /affiliate-offers/[id] shell: page.tsx wrapper + PageFooter mount + Timeframe
// pill + Explain button + OfferSpine class family + MSIconName extension +
// keyframes + reduced-motion coverage).
//
// Every assertion reads a LIVE file at test time (feedback_test_guard_reads_source
// HARD). Anchors match by literal text — regex is only used when the anchor
// is structural (class-name family with wildcard slug).
//
// RED→GREEN proof (per RULES_COMMON §3.2 · SHIP §Tests):
//   1. Comment out `data-page="affiliate-offer-detail-v2"` in page.tsx wrapper.
//   2. Run this test → RED with the missing-anchor line called out.
//   3. Restore → GREEN.
// (Cycled 2026-09-13 by w-aod-a on the wrapper attribute; see SHIP §Tests.)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const PAGE_TSX = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'page.tsx');
const SPINE_TSX = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'OfferSpine.tsx');
const SKIN_CSS = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css');
const ICONS_TSX = join(ROOT, 'src', 'components', 'shell', 'icons.tsx');
const GLOBALS_CSS = join(ROOT, 'src', 'app', 'globals.css');
const NAV_DATA = join(ROOT, 'src', 'components', 'shell', 'nav-data.ts');
const TIMEFRAME_TSX = join(ROOT, 'src', 'components', 'timeframe', 'TimeframeControl.tsx');
const EXPLAIN_TSX = join(ROOT, 'src', 'components', 'ExplainButton.tsx');

const read = (p) => readFileSync(p, 'utf8');

test('page.tsx · wrapper carries data-page="affiliate-offer-detail-v2" and .aod-page class', () => {
  const s = read(PAGE_TSX);
  assert.match(s, /className="aod-page"\s+data-page="affiliate-offer-detail-v2"/, 'expected <div className="aod-page" data-page="affiliate-offer-detail-v2"> wrapper');
});

test('page.tsx · imports affiliate-offer-detail-v2.css (route-scoped skin)', () => {
  const s = read(PAGE_TSX);
  assert.match(s, /import\s+['"]\.\/affiliate-offer-detail-v2\.css['"]/, 'expected import "./affiliate-offer-detail-v2.css"');
});

test('page.tsx · mounts PageFooter with refreshHref bound to current tab', () => {
  const s = read(PAGE_TSX);
  assert.match(s, /import\s+PageFooter\s+from\s+['"]@\/components\/shell\/PageFooter['"]/, 'expected default import PageFooter from @/components/shell/PageFooter');
  assert.match(s, /<PageFooter[\s\S]*?refreshHref=\{`\/affiliate-offers\/\$\{offerId\}\?tab=\$\{tab\}`\}/, 'expected <PageFooter refreshHref=`/affiliate-offers/${offerId}?tab=${tab}` … />');
  assert.match(s, /lastSyncTime=\{lastSyncTime\}/, 'expected lastSyncTime={lastSyncTime} prop bind');
});

test('page.tsx · TimeframeControl mounted with variant="pill" showCompare={false} (D398 spec:53 + D432 all-role)', () => {
  const s = read(PAGE_TSX);
  assert.match(s, /import\s+TimeframeControl\s+from\s+['"]@\/components\/timeframe\/TimeframeControl['"]/, 'expected default import TimeframeControl');
  assert.match(s, /<TimeframeControl\s+variant="pill"\s+showCompare=\{false\}\s*\/>/, 'expected <TimeframeControl variant="pill" showCompare={false} />');
});

test('page.tsx · ExplainButton mounted with variant="pill" topic="billing-canon" (spec:63 + A88)', () => {
  const s = read(PAGE_TSX);
  assert.match(s, /import\s+ExplainButton\s+from\s+['"]@\/components\/ExplainButton['"]/, 'expected default import ExplainButton');
  assert.match(s, /<ExplainButton\s+topic="billing-canon"\s+variant="pill"\s*\/>/, 'expected <ExplainButton topic="billing-canon" variant="pill" />');
});

test('page.tsx · breadcrumb href /affiliate-offers matches nav-data.ts:85 registry (D133 · not typed)', () => {
  const page = read(PAGE_TSX);
  const nav = read(NAV_DATA);
  // Breadcrumb literal href in JSX; nav-data registers the same href for the top-level entry.
  assert.match(page, /<Link\s+href="\/affiliate-offers">Affiliate Offers<\/Link>/, 'expected breadcrumb <Link href="/affiliate-offers">Affiliate Offers</Link>');
  assert.match(nav, /\{\s*href:\s*['"]\/affiliate-offers['"]\s*,\s*label:\s*['"]Affiliate Offers['"]/, 'expected nav-data registry entry { href: "/affiliate-offers", label: "Affiliate Offers", ... }');
});

test('OfferSpine.tsx · preserves single <nav aria-label="Trục làm việc dự án"> (D319 · one-nav law)', () => {
  const s = read(SPINE_TSX);
  const navCount = (s.match(/<nav\b/g) || []).length;
  assert.equal(navCount, 1, `expected exactly 1 <nav> in OfferSpine.tsx, got ${navCount}`);
  assert.match(s, /aria-label="Trục làm việc dự án"/, 'expected aria-label="Trục làm việc dự án"');
});

test('OfferSpine.tsx · consumes .aod-spine__node--<slug> family (α restyle · no CAT_NODE Tailwind map)', () => {
  const s = read(SPINE_TSX);
  assert.match(s, /aod-spine__node aod-spine__node--\$\{step\.slug\}/, 'expected className interpolation aod-spine__node aod-spine__node--${step.slug}');
  assert.match(s, /aod-spine__node--focal/, 'expected focal modifier class');
  assert.doesNotMatch(s, /\bCAT_NODE\b/, 'CAT_NODE Tailwind map must be removed (α replaces with .aod-spine__node--<slug>)');
  assert.doesNotMatch(s, /\bCAT_CHIP_FOCAL\b/, 'CAT_CHIP_FOCAL Tailwind map must be removed');
});

test('OfferSpine.tsx · connector wrapper class .aod-spine__arrow--<prev-slug> (spec:79/89/99/109/119)', () => {
  const s = read(SPINE_TSX);
  assert.match(s, /aod-spine__arrow aod-spine__arrow--\$\{prevSlug\}/, 'expected className interpolation aod-spine__arrow aod-spine__arrow--${prevSlug}');
});

test('OfferSpine.tsx · SPINE_STEPS.map preserved · deriveStepStatus preserved (V3 guard)', () => {
  const s = read(SPINE_TSX);
  assert.match(s, /SPINE_STEPS\.map/, 'expected SPINE_STEPS.map to survive restyle');
  assert.match(s, /deriveStepStatus\(step\.slug, data\)/, 'expected deriveStepStatus(step.slug, data) call');
});

test('icons.tsx · MSIconName union includes 37 K-AOD-α slugs (spec parity · D379 verified)', () => {
  const s = read(ICONS_TSX);
  const SLUGS = [
    'account_balance_wallet','add_circle','alt_route','arrow_forward','assignment_ind',
    'attach_money','badge','campaign','check','checklist','chevron_right','contact_page',
    'content_copy','credit_card','dashboard','download','expand_more','fingerprint',
    'handshake','hourglass_top','language','link','lock','mail','monitoring',
    'question_mark','refresh','save','search','speed','sync','task_alt',
    'travel_explore','trending_up','unfold_more','verified','workspace_premium',
  ];
  assert.equal(SLUGS.length, 37, 'sanity: 37 K-AOD-α MS slugs enumerated');
  const missing = SLUGS.filter((slug) => !s.includes(`'${slug}'`));
  assert.equal(missing.length, 0, `MSIconName missing K-AOD-α slugs: ${missing.join(', ')}`);
});

test('globals.css · @keyframes v2growx AND v2arrowx declared (A33 · A34 spec:20-21)', () => {
  const s = read(GLOBALS_CSS);
  const growx = (s.match(/@keyframes\s+v2growx\b/g) || []).length;
  const arrowx = (s.match(/@keyframes\s+v2arrowx\b/g) || []).length;
  assert.equal(growx, 1, `@keyframes v2growx should be declared exactly once, got ${growx}`);
  assert.equal(arrowx, 1, `@keyframes v2arrowx should be declared exactly once, got ${arrowx}`);
});

test('globals.css · reduced-motion selector covers v2growx (via [class*="v2grow"]) and v2arrowx (via [class*="v2arrow"])', () => {
  const s = read(GLOBALS_CSS);
  // Substring [class*="v2grow"] catches "v2growx" — spec sanity check.
  assert.match(s, /\[class\*="v2grow"\]/, 'reduced-motion must contain [class*="v2grow"] (catches v2growx)');
  assert.match(s, /\[class\*="v2arrow"\]/, 'reduced-motion must contain [class*="v2arrow"] (catches v2arrowx)');
});

test('globals.css · .gag-main:has([data-page="affiliate-offer-detail-v2"]) padding rule present (A23/A24)', () => {
  const s = read(GLOBALS_CSS);
  assert.match(s, /\.gag-main:has\(\[data-page="affiliate-offer-detail-v2"\]\)\s*\{[^}]*padding:\s*var\(--sp-28px\)\s+var\(--sp-36px\)\s+var\(--sp-10\);/, 'expected .gag-main:has([data-page="affiliate-offer-detail-v2"]) { padding: var(--sp-28px) var(--sp-36px) var(--sp-10); }');
});

test('affiliate-offer-detail-v2.css · has all 4 β/γ/δ/ε append markers so later blocks branch cleanly', () => {
  const s = read(SKIN_CSS);
  assert.match(s, /═══\s+β\s+·.*appends/, 'β append marker missing');
  assert.match(s, /═══\s+γ\s+·.*appends/, 'γ append marker missing');
  assert.match(s, /═══\s+δ\s+·.*appends/, 'δ append marker missing');
  assert.match(s, /═══\s+ε\s+·.*appends/, 'ε append marker missing');
});

test('TimeframeControl.tsx · variant prop declared with default "legacy" (zero /dashboard change) + pill branch renders .aod-tf', () => {
  const s = read(TIMEFRAME_TSX);
  assert.match(s, /variant\?:\s*['"]legacy['"]\s*\|\s*['"]pill['"]/, 'expected variant?: "legacy" | "pill" prop');
  assert.match(s, /const\s+variant\s*=\s*props\.variant\s*\?\?\s*['"]legacy['"]/, 'expected default fallback to "legacy"');
  assert.match(s, /'aod-tf'/, 'expected .aod-tf container class in pill branch');
  assert.match(s, /'aod-tf__btn tf-focus'/, 'expected .aod-tf__btn class in pill branch');
  assert.match(s, /'aod-tfpanel-btn'/, 'expected .aod-tfpanel-btn class in pill branch');
});

test('ExplainButton.tsx · variant="pill" renders .aod-explain with question_mark MS glyph + title="Giải thích chỉ số" (A88 · spec:63)', () => {
  const s = read(EXPLAIN_TSX);
  assert.match(s, /variant\?:\s*['"]legacy['"]\s*\|\s*['"]pill['"]/, 'expected variant?: "legacy" | "pill" prop');
  assert.match(s, /['"]Giải thích chỉ số['"]/, 'expected exact tooltip literal "Giải thích chỉ số" (no "tiền" suffix)');
  assert.match(s, /className="aod-explain"/, 'expected className="aod-explain" on pill trigger');
  assert.match(s, /className="aod-explain__icon"[\s\S]*question_mark/, 'expected question_mark MS glyph inside .aod-explain__icon');
});
