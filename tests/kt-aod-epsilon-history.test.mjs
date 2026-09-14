// kt-aod-epsilon-history (K-AOD-ε · 2026-09-14 · D398 §History · D433 parser law)
//
// Two tiers of assertions:
//
//   TIER A · classifier truth (unit-shape · imports the REAL .mjs)
//     Exercises the truc map, meta parse fallback, delta sign inference,
//     target/change extraction — one assertion per branch. If a new action
//     prefix is added to the map, this test either PASSes (behaviour intact)
//     or fails at the exact new-prefix row (which is the point).
//
//   TIER B · source-parity (grep-verified against HistoryTab.tsx)
//     Asserts the tab file consumes `classifyAuditRow` from the real
//     `@/lib/audit/offer-history` module (RULE-3 no mirror), and that it
//     renders 7 <th> cells in order per spec (Time · Actor · Trục · Action ·
//     Đối tượng · Thay đổi · Biến động ($)).
//
// D433 says parser is best-effort; unknowns collapse to `—`. TIER A pins
// every collapse point.
//
// RED→GREEN proof — see SHIP §Tests:
//   RED  · replace `startsWith('REFLINK.')` in offer-history.mjs with
//          `startsWith('LINK.')` → TIER A REFLINK.* → 'ads' fails.
//   GREEN · revert.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyAuditRow,
  TRUC_LABELS,
  TRUC_ICONS,
  TRUC_HUES,
} from '../src/lib/audit/offer-history.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const HISTORY_TSX = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'HistoryTab.tsx');

/* ═══════════════════════════════ TIER A ═══════════════════════════════ */

test('classifyAuditRow · AFFILIATE_PROFILE.HANDOVER → overview (staff assignment)', () => {
  const r = classifyAuditRow({ action: 'AFFILIATE_PROFILE.HANDOVER' });
  assert.equal(r.trục, 'overview');
  assert.equal(r.trucLabel, 'Tổng quan');
  assert.equal(r.trucIcon, 'dashboard');
  assert.equal(r.trucHue, 'zinc');
});

test('classifyAuditRow · AFFILIATE_PROFILE.RETURN → overview', () => {
  const r = classifyAuditRow({ action: 'AFFILIATE_PROFILE.RETURN' });
  assert.equal(r.trục, 'overview');
});

test('classifyAuditRow · AFFILIATE_PROFILE.UPDATE → profile', () => {
  const r = classifyAuditRow({ action: 'AFFILIATE_PROFILE.UPDATE' });
  assert.equal(r.trục, 'profile');
  assert.equal(r.trucLabel, 'Hồ sơ');
  assert.equal(r.trucIcon, 'contact_page');
  assert.equal(r.trucHue, 'cyan');
});

test('classifyAuditRow · PARTICIPATION.SOFT_DELETE → profile', () => {
  const r = classifyAuditRow({ action: 'PARTICIPATION.SOFT_DELETE' });
  assert.equal(r.trục, 'profile');
});

test('classifyAuditRow · REFLINK.VIA_CHANGE → ads', () => {
  const r = classifyAuditRow({ action: 'REFLINK.VIA_CHANGE' });
  assert.equal(r.trục, 'ads');
  assert.equal(r.trucLabel, 'Quảng cáo');
  assert.equal(r.trucIcon, 'campaign');
  assert.equal(r.trucHue, 'orange');
});

test('classifyAuditRow · COMMISSION.SALE.EDIT → commission', () => {
  const r = classifyAuditRow({ action: 'COMMISSION.SALE.EDIT' });
  assert.equal(r.trục, 'commission');
  assert.equal(r.trucLabel, 'Hoa hồng');
  assert.equal(r.trucIcon, 'workspace_premium');
  assert.equal(r.trucHue, 'violet');
});

test('classifyAuditRow · TOPUP.CREATE → cashflow', () => {
  const r = classifyAuditRow({ action: 'TOPUP.CREATE' });
  assert.equal(r.trục, 'cashflow');
  assert.equal(r.trucLabel, 'Dòng tiền');
  assert.equal(r.trucIcon, 'account_balance_wallet');
  assert.equal(r.trucHue, 'emerald');
});

test('classifyAuditRow · EXPENSE.ADD → cashflow', () => {
  const r = classifyAuditRow({ action: 'EXPENSE.ADD' });
  assert.equal(r.trục, 'cashflow');
});

test('classifyAuditRow · OFFER.CREATE → overview', () => {
  const r = classifyAuditRow({ action: 'OFFER.CREATE' });
  assert.equal(r.trục, 'overview');
});

test('classifyAuditRow · unknown action → null (chip renders `—`)', () => {
  const r = classifyAuditRow({ action: 'SOME.WEIRD.ACTION' });
  assert.equal(r.trục, null);
  assert.equal(r.trucLabel, null);
  assert.equal(r.trucIcon, null);
  assert.equal(r.trucHue, null);
});

test('classifyAuditRow · empty action → null', () => {
  const r = classifyAuditRow({ action: '' });
  assert.equal(r.trục, null);
});

test('classifyAuditRow · null metaJson → target/change/deltaUsd all null', () => {
  const r = classifyAuditRow({ action: 'OFFER.CREATE', metaJson: null });
  assert.equal(r.target, null);
  assert.equal(r.changeFrom, null);
  assert.equal(r.changeTo, null);
  assert.equal(r.deltaUsd, null);
});

test('classifyAuditRow · malformed metaJson → target falls back to <target>#<id>', () => {
  const r = classifyAuditRow({
    action: 'OFFER.UPDATE',
    metaJson: '{not valid json',
    target: 'AffiliateOffer',
    targetId: '42',
  });
  assert.equal(r.target, 'AffiliateOffer#42');
});

test('classifyAuditRow · meta.offerCode wins over target/targetId', () => {
  const r = classifyAuditRow({
    action: 'OFFER.UPDATE',
    metaJson: JSON.stringify({ offerCode: 'EVER' }),
    target: 'AffiliateOffer',
    targetId: '42',
  });
  assert.equal(r.target, 'EVER');
});

test('classifyAuditRow · change pair {before, after} extracts both sides', () => {
  const r = classifyAuditRow({
    action: 'OFFER.UPDATE',
    metaJson: JSON.stringify({ before: 'Enabled', after: 'Paused' }),
  });
  assert.equal(r.changeFrom, 'Enabled');
  assert.equal(r.changeTo, 'Paused');
});

test('classifyAuditRow · change pair {from, to} works too', () => {
  const r = classifyAuditRow({
    action: 'COMMISSION.SALE.EDIT',
    metaJson: JSON.stringify({ from: 'PENDING', to: 'APPROVED' }),
  });
  assert.equal(r.changeFrom, 'PENDING');
  assert.equal(r.changeTo, 'APPROVED');
});

test('classifyAuditRow · deltaUsd from explicit amountUsd is positive for inflow verbs', () => {
  const r = classifyAuditRow({
    action: 'TOPUP.CREATE',
    metaJson: JSON.stringify({ amountUsd: 300 }),
  });
  assert.equal(r.deltaUsd, 300);
});

test('classifyAuditRow · deltaUsd from amountUsd is NEGATIVE for expense/refund verbs', () => {
  const r1 = classifyAuditRow({
    action: 'EXPENSE.ADD',
    metaJson: JSON.stringify({ amountUsd: 28 }),
  });
  assert.equal(r1.deltaUsd, -28);
  const r2 = classifyAuditRow({
    action: 'TOPUP.REFUND',
    metaJson: JSON.stringify({ amountUsd: 46.8 }),
  });
  assert.equal(r2.deltaUsd, -46.8);
});

test('classifyAuditRow · amount+currency=USD in meta accepted as USD delta', () => {
  const r = classifyAuditRow({
    action: 'COMMISSION.SALE.EDIT',
    metaJson: JSON.stringify({ amount: 980, currency: 'USD' }),
  });
  assert.equal(r.deltaUsd, 980);
});

test('classifyAuditRow · VND-only meta yields null deltaUsd (kỳ 4 wires FX)', () => {
  const r = classifyAuditRow({
    action: 'TOPUP.CREATE',
    metaJson: JSON.stringify({ amount: 8000000, currency: 'VND' }),
  });
  assert.equal(r.deltaUsd, null);
});

test('TRUC_* maps expose the five axes and stay in sync', () => {
  for (const key of ['overview', 'profile', 'ads', 'commission', 'cashflow']) {
    assert.ok(TRUC_LABELS[key], `TRUC_LABELS missing ${key}`);
    assert.ok(TRUC_ICONS[key], `TRUC_ICONS missing ${key}`);
    assert.ok(TRUC_HUES[key], `TRUC_HUES missing ${key}`);
  }
});

/* ═══════════════════════════════ TIER B ═══════════════════════════════ */

test('HistoryTab imports classifyAuditRow from the real @/lib/audit/offer-history (RULE-3 no mirror)', () => {
  const src = readFileSync(HISTORY_TSX, 'utf8');
  assert.match(
    src,
    /from ['"]@\/lib\/audit\/offer-history(?:\.mjs)?['"]/,
    'HistoryTab.tsx must import from @/lib/audit/offer-history (no local mirror)',
  );
  assert.match(src, /\bclassifyAuditRow\b/, 'HistoryTab.tsx must call classifyAuditRow');
});

test('HistoryTab renders 7 audit-table <th> cells: Time · Actor · Trục · Action · Đối tượng · Thay đổi · Biến động ($)', () => {
  const src = readFileSync(HISTORY_TSX, 'utf8');
  const expected = ['Time', 'Actor', 'Trục', 'Action', 'Đối tượng', 'Thay đổi', 'Biến động ($)'];
  for (const label of expected) {
    assert.ok(src.includes(`>${label}<`), `HistoryTab.tsx missing <th>${label}</th>`);
  }
});

test('HistoryTab uses the aod-card class (α primitive) — no inline hex, no lp-table', () => {
  const src = readFileSync(HISTORY_TSX, 'utf8');
  assert.ok(src.includes('aod-card'), 'HistoryTab must use .aod-card primitive from ε CSS append');
  assert.doesNotMatch(src, /className="[^"]*\blp-table\b[^"]*"/, 'legacy lp-table class must be gone');
  assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, 'no inline hex allowed in HistoryTab');
});

test('HistoryTab never queries prisma.systemAuditLog (D045 · D078 defense-in-depth)', () => {
  const src = readFileSync(HISTORY_TSX, 'utf8');
  // Strip comments before scanning — the file body may reference the model
  // NAME in explanatory comments (that's the D045 gate documented), but must
  // never call `prisma.systemAuditLog.*` in code.
  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, (_m, p) => p);
  assert.doesNotMatch(
    stripped,
    /\bprisma\s*\.\s*systemAuditLog\b/,
    'HistoryTab must never call prisma.systemAuditLog (D045 · D078)',
  );
});

// K-AOD-ε-M4-HF · ε-H2 · Master 4 drift audit 14/09
// Prod probe on offer 42 row 1 showed action cell = `PARTICIPATION.CREATE`
// while spec wants lowercase.dot (participation.create, commission.approve,
// topup.create, expense.add, ...). Writer stays uppercase (D433 defer to kỳ 4
// K-AUDIT-META-V2); the render layer down-cases at display time.

test('ε-M4-HF · HistoryTab action cell renders l.action.toLowerCase() (lowercase.dot per spec)', () => {
  const src = readFileSync(HISTORY_TSX, 'utf8');
  assert.match(
    src,
    /\bl\.action\.toLowerCase\(\)/,
    'ε-H2: action cell must render l.action.toLowerCase() · spec labels are lowercase.dot',
  );
});

test('HistoryTab renders header "Audit log" + count + Vietnamese trục-list sub-text (spec:825)', () => {
  const src = readFileSync(HISTORY_TSX, 'utf8');
  assert.ok(src.includes('Audit log'), 'HistoryTab must render "Audit log" header per spec:825');
  assert.match(
    src,
    /Ghi chép biến động của cả 5 trục/,
    'HistoryTab must render the 5-trục sub-text per spec:826',
  );
});
