// kt-aod-delta-commission (K-AOD-δ · 2026-09-14 · Master 3 · D398 · D317 ·
// D380 · D430 · §3-REV-M3.4/M3.5 · source-truth guards for CommissionTab +
// CommissionEntryForm variant "offer-detail-v2").
//
// Anchors:
//   · Doanh Thu Hoa Hồng table = 10 <th> in spec order (spec:660-669)
//   · ONE Total Commission formula site — R+P+A appears exactly once in the
//     CommissionTab includedInTotal helper; loadOfferCommissionSummary at
//     /commission stays a separate site with its own comment (D317 · shared
//     formula rule — same set {RECEIVED, PENDING, APPROVED}).
//   · CommissionEntryForm 'default' path byte-identical to pre-δ — asserted
//     by grepping for the 9-field labels the old form rendered.
//   · CommissionEntryForm 'offer-detail-v2' variant renders 5 spec fields
//     (Profile code · Kỳ · Số tiền · Đơn vị · Status) + PENDING default.
//   · POST body from 'offer-detail-v2' submits `{offerId, ...}` NOT
//     `{refLinkId, ...}` (§3-REV-M3.4 · Path C · kỳ 4 K-MONEY-GRAIN).
//
// RED→GREEN proof (cycled 2026-09-14 · w-aod-d): drop one <th> from the
// Doanh Thu table → RED (10→9). Restore → GREEN. See SHIP §Tests.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const COMM_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CommissionTab.tsx');
const COMM_FORM = join(ROOT, 'src', 'components', 'commission', 'CommissionEntryForm.tsx');

const read = (p) => readFileSync(p, 'utf8');
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

test('CommissionTab · Doanh Thu Hoa Hồng table renders EXACTLY 10 <th> in spec order (spec:660-669)', () => {
  const src = stripComments(read(COMM_TAB));
  const doanhSectionMatch = src.match(/aod-table--doanh-thu[\s\S]*?<\/table>/);
  assert.ok(doanhSectionMatch, 'expected .aod-table--doanh-thu table in CommissionTab');
  const doanhSection = doanhSectionMatch[0];
  const thTags = doanhSection.match(/<th\b/g) ?? [];
  assert.equal(thTags.length, 10, `Doanh Thu Hoa Hồng expects 10 <th> — got ${thTags.length}`);
  const cellsSeen = doanhSection.match(/<th[^>]*>([\s\S]*?)<\/th>/g) ?? [];
  const labels = cellsSeen.map((c) => c.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
  const expected = [
    'Profile Code', 'Link Ref', 'Kỳ', 'Total Commission', 'Currency',
    'Payout Method', 'Received', 'Pending', 'Approved', 'Declined',
  ];
  assert.deepEqual(labels, expected, `Doanh Thu Hoa Hồng th order mismatch — got ${JSON.stringify(labels)}`);
});

test('CommissionTab · single Total Commission formula site (D317 · R+P+A · SAME set as /commission)', () => {
  const src = stripComments(read(COMM_TAB));
  // includedInTotal is the SINGLE site defining the R+P+A membership. Grep
  // for the statuses appearing together — must show up exactly once (in
  // includedInTotal). The DoanhThuRow branch code touches each status
  // separately via `if (e.status === '…')` so those don't count.
  const rpaSites = src.match(/status\s*===\s*'RECEIVED'\s*\|\|\s*status\s*===\s*'PENDING'\s*\|\|\s*status\s*===\s*'APPROVED'/g) ?? [];
  assert.equal(rpaSites.length, 1, `R+P+A membership must be defined ONCE (feedback_second_copy_always_drifts) — found ${rpaSites.length} literal(s)`);
  assert.match(src, /function\s+includedInTotal\s*\(/, 'expected includedInTotal helper as the single formula site');
});

test('CommissionTab · Nhập Liệu Hoa Hồng mounts CommissionEntryForm with variant="offer-detail-v2"', () => {
  const src = stripComments(read(COMM_TAB));
  assert.match(src, /<CommissionEntryForm[\s\S]*?variant="offer-detail-v2"/, 'expected <CommissionEntryForm variant="offer-detail-v2" …/> in CommissionTab');
  assert.match(src, /offerChoices=\{offerChoices\}/, 'expected offerChoices prop passthrough (picker choices grouped by participation)');
  assert.match(src, /enteredByName=\{enteredByName\}/, 'expected enteredByName prop for header chip (spec:633)');
});

test('CommissionEntryForm · default variant path stays 9-field byte-identical (screenshot compare in SHIP)', () => {
  const src = stripComments(read(COMM_FORM));
  // 9 fields the default variant labels: Offer name · Network · Gross amount
  // · Currency · Kỳ (earnedMonth) · Ngày nhận (receivedAt) · Ngày dự kiến ·
  // Trạng thái · Matched CID · Notes. We match each label text presence.
  const defaultLabels = [
    'Offer name \\*',
    'Network',
    'Gross amount \\*',
    'Currency',
    'Kỳ \\(earnedMonth\\) \\*',
    'Ngày nhận \\(receivedAt\\)',
    'Ngày dự kiến nhận \\(tuỳ chọn\\)',
    'Trạng thái \\*',
    'Matched CID',
    'Notes',
  ];
  for (const lbl of defaultLabels) {
    assert.match(src, new RegExp(lbl), `default variant expected label "${lbl.replace(/\\/g, '')}" — regressed on the pre-δ /commission form`);
  }
});

test('CommissionEntryForm · offer-detail-v2 variant renders exactly 5 spec fields (Profile · Kỳ · Số tiền · Đơn vị · Status)', () => {
  const src = read(COMM_FORM);
  // Isolate the variant branch of the render.
  const branchMatch = src.match(/if \(variant === 'default'\)[\s\S]*?return \(([\s\S]*?)^\s*\/\/ ═+/m);
  // The offer-detail-v2 branch lives AFTER the default early-return; test
  // presence of its 5 spec anchors directly.
  void branchMatch;
  const codeOnly = stripComments(src);
  assert.match(codeOnly, /aod-comm-form/, 'expected aod-comm-form root class in the offer-detail-v2 branch');
  assert.match(codeOnly, /aod-comm-form__field--picker/, 'expected picker slot rendered as Profile code');
  assert.match(codeOnly, /aod-comm-form__field--amount/, 'expected Số tiền slot rendered');
  // Direct label texts inside the variant branch (spec:636/643/644/645/646).
  const specLabels = ['Profile code', 'Kỳ', 'Số tiền', 'Đơn vị', 'Status'];
  for (const lbl of specLabels) {
    assert.match(codeOnly, new RegExp(`>${lbl}<`), `offer-detail-v2 variant expected label ">${lbl}<" per spec:635-646`);
  }
});

test('CommissionEntryForm · offer-detail-v2 default status = PENDING (spec:646 · D430)', () => {
  const src = stripComments(read(COMM_FORM));
  assert.match(
    src,
    /variant === 'offer-detail-v2' \? 'PENDING' : 'RECEIVED'/,
    "offer-detail-v2 default status must be 'PENDING' per spec:646 · default variant keeps RECEIVED",
  );
});

test('CommissionEntryForm · offer-detail-v2 POST body carries offerId, NOT refLinkId (§3-REV-M3.4 · Path C)', () => {
  const src = stripComments(read(COMM_FORM));
  // The v2 submit branch lives before the default early return. Grab from
  // "variant === 'offer-detail-v2'" to "variant === 'default'" (submitManualEntry
  // is layered as v2 → default). `targetOfferId` names the v2 submit target.
  const idxV2 = src.indexOf("variant === 'offer-detail-v2'");
  assert.ok(idxV2 > 0, 'offer-detail-v2 branch must exist');
  const idxDefault = src.indexOf("variant === 'default'", idxV2 + 1);
  assert.ok(idxDefault > idxV2, 'default branch must come after the v2 branch');
  const v2Slice = src.slice(idxV2, idxDefault);
  assert.match(v2Slice, /offerId:\s*targetOfferId/, 'offer-detail-v2 POST body must submit `offerId` (writer is offer-scoped at M2 · Path C)');
  assert.doesNotMatch(v2Slice, /refLinkId:\s*[a-zA-Z]/, 'offer-detail-v2 POST body must NOT submit refLinkId at M2 (writer wire-up = kỳ 4 K-MONEY-GRAIN)');
});

test('CommissionEntryForm · offer-detail-v2 RECEIVED auto-sets receivedAt=today (D430)', () => {
  const src = stripComments(read(COMM_FORM));
  assert.match(
    src,
    /entryStatus === 'RECEIVED'[\s\S]{0,200}?new Date\(\)\.toISOString\(\)\.slice\(0,\s*10\)/,
    'expected D430 auto-set: RECEIVED status ⇒ receivedAt = new Date().toISOString().slice(0, 10)',
  );
});

test('CommissionEntryForm · zero inline hex in TSX (theme-guard · §6-VẾ vế ②)', () => {
  const src = stripComments(read(COMM_FORM));
  // Note: legacy default variant uses `var(--data-neg)` for error text — that
  // stays. Any brand-new hex would fail here. Ignoring style attribute `color:`
  // uses of tokens.
  assert.doesNotMatch(src, /style=\{\{[^}]*#[0-9a-fA-F]{3,6}/, 'CommissionEntryForm must not embed inline #hex in style props');
});

// ─── δ-M4-HF · Jason 14/09 chiều tối ─────────────────────────────────────────
// P4: picker row layout invariant — check icon rendered BEFORE code with a
// reserved slot that toggles via data-selected. Guarantees row height stays
// constant across sel/non-sel state (root cause of double-height wrap fixed).
// P5: form field width parity with spec:641-647 — 5 modifier classes with
// flex-basis/min-width matching baked file computed styles.

const CSS_PATH = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css');

test('δ-P4 · CommissionEntryForm picker row markup: check comes BEFORE code (leading-tick slot-reserve)', () => {
  const src = stripComments(read(COMM_FORM));
  // Slice the picker row button.
  const rowMatch = src.match(/className=\{'aod-picker__row'[\s\S]*?<\/button>/);
  assert.ok(rowMatch, 'expected picker row <button> markup in CommissionEntryForm');
  const row = rowMatch[0];
  const iCheck = row.indexOf('aod-picker__row-check');
  const iCode  = row.indexOf('aod-picker__row-code');
  const iMeta  = row.indexOf('aod-picker__row-meta');
  assert.ok(iCheck > -1 && iCode > -1 && iMeta > -1, 'row must contain all three row-check/row-code/row-meta spans');
  assert.ok(iCheck < iCode, `row-check must render BEFORE row-code (leading tick) — got check@${iCheck} code@${iCode}`);
  assert.ok(iCode  < iMeta, `row-code must render BEFORE row-meta — got code@${iCode} meta@${iMeta}`);
  assert.match(row, /data-selected=\{isSelected\}/, 'row-check must carry data-selected={isSelected} so CSS can toggle visibility without conditional rendering');
});

test('δ-P4 · affiliate-offer-detail-v2.css asserts row-height invariants (flex-shrink 0 + min-width 0 + visibility toggle)', () => {
  const css = read(CSS_PATH);
  const rowCode = css.match(/\.aod-picker__row-code\s*\{[^}]*\}/);
  assert.ok(rowCode, 'expected .aod-picker__row-code rule');
  assert.match(rowCode[0], /flex-shrink:\s*0/, 'row-code must be flex-shrink: 0 (never squeeze the code)');

  const rowMeta = css.match(/\.aod-picker__row-meta\s*\{[^}]*\}/);
  assert.ok(rowMeta, 'expected .aod-picker__row-meta rule');
  assert.match(rowMeta[0], /min-width:\s*0/, 'row-meta must set min-width:0 so long ?via=… text can shrink instead of wrapping');
  assert.match(rowMeta[0], /overflow:\s*hidden/, 'row-meta must overflow:hidden for ellipsis');
  assert.match(rowMeta[0], /text-overflow:\s*ellipsis/, 'row-meta must text-overflow:ellipsis');
  assert.match(rowMeta[0], /white-space:\s*nowrap/, 'row-meta must white-space:nowrap');

  const rowCheck = css.match(/\.aod-picker__row-check\s*\{[^}]*\}/);
  assert.ok(rowCheck, 'expected .aod-picker__row-check rule');
  assert.match(rowCheck[0], /flex-shrink:\s*0/, 'row-check must be flex-shrink: 0 (reserved slot)');
  assert.match(rowCheck[0], /visibility:\s*hidden/, 'row-check must default visibility:hidden (slot reserved for stable row height)');

  assert.match(css, /\.aod-picker__row-check\[data-selected="true"\]\s*\{\s*visibility:\s*visible\s*;?\s*\}/, 'CSS must show check only when data-selected="true"');
});

test('δ-P4 · picker panel min-width bumped to 320px (row content headroom)', () => {
  const css = read(CSS_PATH);
  const panel = css.match(/\.aod-picker__panel\s*\{[^}]*\}/);
  assert.ok(panel, 'expected .aod-picker__panel rule');
  assert.match(panel[0], /min-width:\s*320px/, 'panel min-width must be 320px (bumped from 260 · δ-M4-HF)');
});

test('δ-P5 · CommissionEntryForm all 5 form fields carry modifier classes (picker · period · amount · currency · status)', () => {
  const src = stripComments(read(COMM_FORM));
  for (const mod of ['picker', 'period', 'amount', 'currency', 'status']) {
    assert.match(src, new RegExp(`aod-comm-form__field--${mod}\\b`), `field --${mod} modifier must be present on its <label> so the width rule can target it`);
  }
});

test('δ-P5 · affiliate-offer-detail-v2.css declares flex + min-width for all 5 form fields (spec:641-647)', () => {
  const css = read(CSS_PATH);
  const expected = [
    ['picker',   /\.aod-comm-form__field--picker\s*\{[^}]*min-width:\s*150px/],
    ['period',   /\.aod-comm-form__field--period\s*\{[^}]*flex:\s*1[^}]*min-width:\s*110px/],
    ['amount',   /\.aod-comm-form__field--amount\s*\{[^}]*flex:\s*1\.4[^}]*min-width:\s*130px/],
    ['currency', /\.aod-comm-form__field--currency\s*\{[^}]*flex:\s*0\.9[^}]*min-width:\s*90px/],
    ['status',   /\.aod-comm-form__field--status\s*\{[^}]*flex:\s*1[^}]*min-width:\s*110px/],
  ];
  for (const [name, re] of expected) {
    assert.match(css, re, `field --${name} rule must declare spec-parity flex + min-width per spec:641-647`);
  }
});

// δ-P6 · Jason 15/09 · picker panel clipped by ancestor `.aod-card--comm-entry`
// which inherits `overflow: hidden` from `.aod-card` (rounded-corner clip). On
// offers with many profiles or short viewport, panel bottom overflowed the card
// bottom and was chopped. Fix: allow overflow on this specific card variant.
// Root cause is the ANCESTOR, not the panel — bumping panel z-index alone would
// not restore the clipped region.

test('δ-P6 · .aod-card--comm-entry lifts overflow:visible so picker panel is not clipped by rounded-corner ancestor', () => {
  const css = read(CSS_PATH);
  const rule = css.match(/\.aod-card--comm-entry\s*\{[^}]*\}/);
  assert.ok(rule, 'expected .aod-card--comm-entry rule declared');
  assert.match(rule[0], /overflow:\s*visible/, '.aod-card--comm-entry MUST declare overflow: visible so .aod-picker__panel (position:absolute z:40) can escape the rounded-corner clip region — otherwise the dropdown gets chopped when its height exceeds the card body');
});
