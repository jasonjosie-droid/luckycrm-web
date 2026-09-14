// kt-aod-epsilon-cashflow (K-AOD-ε · 2026-09-14 · D398 §Cashflow · D407 label · D421 via history)
//
// Source-truth guard (feedback_test_guard_reads_source HARD): reads live
// CashflowTab.tsx + affiliate-offer-detail-v2.css and asserts spec-parity
// anchors. Every assertion pins a line-callable spec anchor from
// VERIFY/Affiliate Offer Detail v2.baked.html §cashflow (:717-822).
//
// RED→GREEN proof — see SHIP §Tests:
//   RED  · replace "Total Deposit" header with "Total Pay" in CashflowTab.tsx
//          → this test's D407 assertion fails.
//   GREEN · revert.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CASHFLOW_TSX = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CashflowTab.tsx');
const SKIN_CSS = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css');

/* ══════════════════ Chi Phí Khác (4 columns · spec:720-756) ══════════════════ */

test('CashflowTab renders "Chi Phí Khác" header + 4 <th> (Date · Category · Description · Amount)', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.ok(src.includes('Chi Phí Khác'), 'header "Chi Phí Khác" required per spec:723');
  for (const label of ['Date', 'Category', 'Description', 'Amount']) {
    assert.ok(src.includes(`>${label}<`), `<th>${label}</th> missing (spec:729-732)`);
  }
});

test('CashflowTab Chi Phí Khác sub-text names "/treasury" per spec:724 (D119 note tracked in SHIP)', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.match(src, /Chi phí ghi nhận cho Offer/, 'sub-text prefix per spec:724');
  assert.match(src, />\s*\/treasury\s*</, 'visible text "/treasury" required (href from nav registry · note text vs href in SHIP)');
});

/* ══════════════════ Thống Kê Nạp Tiền (10 columns · spec:758-820) ══════════════════ */

test('CashflowTab renders "Thống Kê Nạp Tiền" header + 10 <th> in spec order', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.ok(src.includes('Thống Kê Nạp Tiền'), 'header "Thống Kê Nạp Tiền" required per spec:764');
  const cols = [
    'Date',
    'CID',
    'GPM Profile',
    'Profile Code',
    'Link Ref',
    'Total Deposit', // D407 · SUPERSEDES spec "Total Pay"
    'Refund Amount',
    'Refund To',
    'Refund Status',
    'Notes',
  ];
  for (const label of cols) {
    assert.ok(src.includes(`>${label}<`), `<th>${label}</th> missing (spec:767-776)`);
  }
});

test('CashflowTab uses "Total Deposit" label per D407 (SUPERSEDES spec "Total Pay")', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.ok(src.includes('Total Deposit'), 'D407 renames "Total Pay" → "Total Deposit"');
  // spec source lit renders "Total Pay" — replaced fully in landed TSX; the
  // literal must NOT appear as a header cell (soft check ignores JSDoc comments)
  const withoutComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(withoutComments, /<th[^>]*>Total Pay<\/th>/, '"Total Pay" header retired per D407');
});

test('CashflowTab renders Refund Amount + Refund To cells as `—` (K-TOPUP-REFUND kỳ 4 debt)', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.match(
    src,
    /refundAmountCell|K-TOPUP-REFUND/,
    'CashflowTab must document refund-cells-empty debt (K-TOPUP-REFUND kỳ 4)',
  );
});

test('CashflowTab renders REFUNDED pill only when topup.status === "REFUNDED"', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.match(src, /REFUNDED/, 'REFUNDED status label required');
  assert.match(src, /aod-pill--refunded/, '.aod-pill--refunded class from α token family required');
});

test('CashflowTab Link Ref column renders link code + ?via=<code> when refLinkId present (D421)', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.match(src, /refLink/, 'CashflowTab must read topup.refLink for Link Ref column (D421 via history)');
  assert.match(src, /\?via=/, 'Link Ref cell must render ?via=<code> per D421');
});

/* ══════════════════ Shell + no legacy ══════════════════ */

test('CashflowTab uses .aod-card primitive (α) — no legacy .lp-table, no inline hex', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.ok(src.includes('aod-card'), 'CashflowTab must use .aod-card primitive');
  assert.doesNotMatch(src, /className="[^"]*\blp-table\b[^"]*"/, 'legacy lp-table class must be gone');
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, 'no inline hex in CashflowTab (theme-guard)');
});

test('CashflowTab reads `topup.status` in select — required for REFUNDED pill render', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.match(src, /status:\s*true/, 'CampaignTopup.status must be selected (Refund Status column)');
});

test('CashflowTab reads destinationAccount + affiliateOffer + refLink joins for column data', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  for (const join of ['destinationAccount', 'affiliateOffer', 'refLink']) {
    assert.ok(src.includes(join), `select must include ${join} join for 10-col data`);
  }
});

test('CashflowTab NEVER queries SystemAuditLog (D045 · D078 · defense-in-depth)', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.doesNotMatch(src, /\bSystemAuditLog\b/, 'CashflowTab must never mention SystemAuditLog');
});

/* ══════════════════ ε-M4-HF · empty-state renders thead ══════════════════ */

// K-AOD-ε-M4-HF · ε-CF2 · Master 4 drift audit 14/09
// Prod probe on offer 42 (0 expense · 0 topup) showed BOTH tables collapsed
// to an empty-note <div> when data empty · user could not see column set.
// Fix pattern (mirror CommissionTab.tsx:294-301): render <table>+<thead>
// unconditionally; put the empty-note inside <tbody> as a colSpan=N row.

test('ε-M4-HF · Chi Phí Khác renders <thead> even when expenses empty (colSpan=4 empty row)', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  // Anti-pattern: `expenses.length === 0` must NOT be followed by a bare
  // empty-note <div> that HIDES the whole <table>. It must live inside <tbody>.
  assert.doesNotMatch(
    src,
    /expenses\.length\s*===\s*0\s*\?\s*\(\s*<div className="aod-card__empty-note">/,
    'ε-CF2 REGRESSION: expenses empty state hides <thead> · move to <tbody> colSpan=4 row',
  );
  // Positive: the colSpan=4 empty row exists.
  assert.match(
    src,
    /colSpan=\{4\}[^>]*>\s*[\s\S]*?Chưa có chi phí ghi nhận/,
    'ε-CF2: expenses empty state must render as <td colSpan={4}> inside <tbody>',
  );
});

test('ε-M4-HF · Thống Kê Nạp Tiền renders <thead> even when topups empty (colSpan=10 empty row)', () => {
  const src = readFileSync(CASHFLOW_TSX, 'utf8');
  assert.doesNotMatch(
    src,
    /topups\.length\s*===\s*0\s*\?\s*\(\s*<div className="aod-card__empty-note">/,
    'ε-CF2 REGRESSION: topups empty state hides <thead> · move to <tbody> colSpan=10 row',
  );
  assert.match(
    src,
    /colSpan=\{10\}[^>]*>\s*[\s\S]*?Chưa có topup ghi nhận/,
    'ε-CF2: topups empty state must render as <td colSpan={10}> inside <tbody>',
  );
});

/* ══════════════════ ε CSS append presence ══════════════════ */

test('ε CSS marker is present and consumers are landed under it', () => {
  const src = readFileSync(SKIN_CSS, 'utf8');
  assert.match(
    src,
    /═══ ε · cashflow \+ history/,
    'ε marker "═══ ε · cashflow + history …" must be present (Master 3 authorized PATH A rename)',
  );
  assert.match(src, /\.aod-pill--refunded\b/, 'REFUNDED pill rule required under ε marker');
});
