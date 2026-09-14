#!/usr/bin/env node
// K-AOD-γ · 2026-09-14 · w-aod-g · source-truth guard for
// src/components/enrichment/panel.client.tsx compact-branch restyle.
// γ scope: profile-compact-2-cards branch (L358-end) + TC chip labels + writeBack
// footer. Traffic-full branch (L318-355) MUST stay untouched — asserted by
// pinning landed anchors verbatim.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}
const CLIENT_NC = stripComments(CLIENT);

// Isolate compact branch: everything from the marker "// profile-compact-2-cards"
// to the last `}` of the file. Traffic-full block is everything ABOVE that marker
// (below the `useMemo` for columns).
const COMPACT_MARK = '// profile-compact-2-cards';
const idx = CLIENT.indexOf(COMPACT_MARK);
if (idx < 0) throw new Error('γ enrich test: compact branch marker not found');
// Strip comments AFTER slicing so the marker still anchors the branch cut, but
// the assertions run against JSX only (comment mentions of "Traffic + Keyword +
// Register Link" don't dilute regex matches).
const CLIENT_COMPACT_RAW = CLIENT.slice(idx);
const CLIENT_TRAFFIC_RAW = CLIENT.slice(0, idx);
const CLIENT_COMPACT = stripComments(CLIENT_COMPACT_RAW);
const CLIENT_TRAFFIC = stripComments(CLIENT_TRAFFIC_RAW);

// ─── Compact branch (γ owns) ───────────────────────────────────────

test('γ-E-01 · Spec header h2 wraps travel_explore glyph + "Quét Thông Tin Dự Án" (A05)', () => {
  // MSIcon("travel_explore") followed by title text — glyph slug ends up
  // INSIDE the h2 as text content (Material Symbols font glyph render).
  assert.match(CLIENT_COMPACT, /<h2\s+className="aod-enrich-title">[\s\S]{0,200}?travel_explore[\s\S]{0,200}?Quét Thông Tin Dự Án/);
});

test('γ-E-02 · Compact head renders key pill for hasActiveKey + last4', () => {
  assert.match(CLIENT_COMPACT, /aod-keypill/);
  // JSX expression `{keyLast4 ?? '????'}` after literal `key ••••`.
  assert.match(CLIENT_COMPACT, /key\s*••••\{keyLast4/);
});

test('γ-E-03 · Refetch button uses aod-btn-primary h32 with refresh MSIcon', () => {
  assert.match(CLIENT_COMPACT, /aod-btn-primary aod-btn-primary--h32/);
  assert.match(CLIENT_COMPACT, /name="refresh"/);
  assert.match(CLIENT_COMPACT, /state\.kind === 'idle' \? 'Fetch' : 'Refetch'/);
});

test('γ-E-04 · Card 1 = "Affiliate Program" (Network · Commission · Payout Terms · Min Pay · NQC · CAMPs)', () => {
  const card1Rows = ['Network', 'Commission', 'Payout Terms', 'Min Pay'];
  const card1 = CLIENT_COMPACT.match(/Affiliate Program[\s\S]*?<\/dl>/);
  assert.ok(card1, 'Card 1 Affiliate Program not found');
  for (const label of card1Rows) {
    assert.ok(card1[0].includes(`<dt>${label}</dt>`), `Card 1 missing row: ${label}`);
  }
  assert.match(card1[0], /<abbr[^>]*NQC_TOOLTIP[^>]*>NQC<\/abbr>/);
  assert.match(card1[0], /<abbr[^>]*CAMPS_TOOLTIP[^>]*>CAMPs<\/abbr>/);
});

test('γ-E-05 · Card 2 = "Traffic + Keyword + Register Link" (5 spec rows)', () => {
  const card2 = CLIENT_COMPACT.match(/Traffic \+ Keyword \+ Register Link[\s\S]*?<\/dl>/);
  assert.ok(card2, 'Card 2 title not found');
  for (const label of ['Traffic (3 tháng)', 'Top 3 country', 'Top 3 keyword', 'Category', 'Register Link']) {
    assert.ok(card2[0].includes(`<dt>${label}</dt>`), `Card 2 missing row: ${label}`);
  }
});

test('γ-E-06 · 4 TC chips ALWAYS rendered with EXACT labels (spec:386-394)', () => {
  const tc = CLIENT_COMPACT.match(/aod-enrich-tc[\s\S]*?<\/div>\s*\);/);
  assert.ok(tc, 'aod-enrich-tc block not found');
  for (const label of ['TC1 (NQC)', 'TC2 (TREND)', 'TC3 (Recurring/Subscription)', 'TC4 (Enterprise/Team)']) {
    assert.ok(tc[0].includes(label), `TC chip missing label: ${label}`);
  }
  // Met chip carries --met class conditionally · no chip is hidden.
  assert.match(tc[0], /aod-tc aod-tc--met/);
});

test('γ-E-07 · Section label "Tiêu chí đánh giá" with checklist glyph', () => {
  assert.match(CLIENT_COMPACT, /aod-enrich-tc__label[\s\S]{0,120}?name="checklist"[\s\S]{0,80}?Tiêu chí đánh giá/);
});

test('γ-E-08 · Footer "Áp vào Offer" button + disabled title (A97/A98)', () => {
  assert.match(CLIENT_COMPACT, /Áp vào Offer/);
  assert.match(CLIENT_COMPACT, /Chưa có dữ liệu enrichment để áp dụng/);
});

test('γ-E-09 · Footer link uses arrow_forward MSIcon + "Traffic Analysis" (spec:399-402)', () => {
  assert.match(CLIENT_COMPACT, /name="arrow_forward"[\s\S]{0,60}?Traffic Analysis/);
});

test('γ-E-10 · Compact panel uses aod-enrich-* classes (skin appended · not tailwind chrome)', () => {
  for (const cls of ['aod-enrich-panel', 'aod-enrich-head', 'aod-enrich-body', 'aod-enrich-card', 'aod-enrich-dl', 'aod-enrich-tc', 'aod-enrich-foot']) {
    assert.ok(CLIENT_COMPACT.includes(cls), `compact branch missing class: ${cls}`);
  }
});

test('γ-E-11 · Compact branch keeps applyToNullOnly:true locked (§3.1 lock · no policy change)', () => {
  // The applyToNullOnly literal in body is in applyWriteBack callback which
  // sits ABOVE the compact branch. Assert it globally.
  assert.match(CLIENT, /applyToNullOnly:\s*true/);
});

test('γ-E-12 · MSIcon import present (γ head/chips/footer icons)', () => {
  assert.match(CLIENT, /import\s+\{\s*MSIcon\s*\}\s+from\s+['"]@\/components\/shell\/icons['"]/);
});

// ─── Traffic-full branch (γ does NOT own — must stay intact) ────────

test('γ-E-20 · Traffic-full branch header includes provider select (LANDED shape · γ untouched)', () => {
  assert.match(CLIENT_TRAFFIC, /mode\s*===\s*'traffic-full'\s*&&\s*\(\s*<select/);
});

test('γ-E-21 · Traffic-full branch pre-renders table shell (HF-γ-02 landed)', () => {
  // Table structure + iteration over columns is what proves the shell renders
  // even when state != ready (γ-02 landed shape). Comment mentioning
  // "pre-render" was stripped by stripComments — anchor on JSX instead.
  assert.match(CLIENT_TRAFFIC, /<table\s+className="w-full text-xs">/);
  assert.match(CLIENT_TRAFFIC, /columns\.map\(\(c\)\s*=>\s*\(/);
  assert.match(CLIENT_TRAFFIC, /activeRow\s*\?\s*c\.render\(activeRow\)\s*:\s*['"]—['"]/);
});

test('γ-E-22 · Traffic-full branch keeps <abbr title={c.tooltip}> for tooltip columns (γ-03-07)', () => {
  assert.match(CLIENT_TRAFFIC, /<abbr\s+title=\{c\.tooltip\}/);
});

test('γ-E-23 · Traffic-full branch keeps Thử lại button on error state', () => {
  assert.match(CLIENT_TRAFFIC, /<button\s+className="ml-3 underline"\s+onClick=\{fetchAll\}>Thử lại<\/button>/);
});

test('γ-E-24 · NQC/CAMPS tooltip constants preserved (γ-03-10)', () => {
  assert.match(CLIENT, /NQC_TOOLTIP\s*=\s*['"]data 45 ngày gần nhất['"]/);
  assert.match(CLIENT, /CAMPS_TOOLTIP\s*=\s*['"]chiến dịch quảng cáo 45 ngày gần nhất['"]/);
});

test('γ-E-25 · State machine kinds preserved (idle/fetching/ready/error/writing-back · PC-03)', () => {
  assert.match(CLIENT, /kind:\s*['"]idle['"]/);
  assert.match(CLIENT, /kind:\s*['"]fetching['"]/);
  assert.match(CLIENT, /kind:\s*['"]ready['"]/);
  assert.match(CLIENT, /kind:\s*['"]error['"]/);
  assert.match(CLIENT, /kind:\s*['"]writing-back['"]/);
});
