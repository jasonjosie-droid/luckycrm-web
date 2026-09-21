// K-CAMPAIGN-ESTIMATOR · β · Revenue Planner — source-truth verify-vector test.
// Tests the real pure fn (D177 red-turning). Runs under `node scripts/run-tests.mjs`.
// Verify vectors: PLAN §3.3 (affworth live · 10/$5/1.5/25%/$20 · USD).

import { computeRevenue, BY_SCALE_WINNERS } from '../src/lib/estimator/revenue.mjs';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('kt-estimator-revenue');

// ── §3.3 main verify vector (default input) ──────────────────────────────────
const DEFAULT = { winners: 10, profitOrder: 5, ordersDay: 1.5, winPct: 25, testBudget: 20 };
const r = computeRevenue(DEFAULT);
eq(r.perDay,    75,     'perDay');
eq(r.perMonth,  2250,   'perMonth');
eq(r.perYear,   27000,  'perYear');
eq(r.mustTest,  40,     'mustTest');
eq(r.losers,    30,     'losers');
eq(r.testBurn,  600,    'testBurn');
eq(r.netYear1,  26400,  'netYear1');
eq(r.payback,   8,      'payback');

// ── §3.3 by-scale vectors ({perMonth, perYear, mustTest, testBurn, netYear1}) ─
const BY = {
  3:  { perMonth: 675,   perYear: 8100,   mustTest: 12,  testBurn: 180,  netYear1: 7920 },
  5:  { perMonth: 1125,  perYear: 13500,  mustTest: 20,  testBurn: 300,  netYear1: 13200 },
  10: { perMonth: 2250,  perYear: 27000,  mustTest: 40,  testBurn: 600,  netYear1: 26400 },
  20: { perMonth: 4500,  perYear: 54000,  mustTest: 80,  testBurn: 1200, netYear1: 52800 },
  30: { perMonth: 6750,  perYear: 81000,  mustTest: 120, testBurn: 1800, netYear1: 79200 },
  50: { perMonth: 11250, perYear: 135000, mustTest: 200, testBurn: 3000, netYear1: 132000 },
};
eq(JSON.stringify(r.byScale.map((x) => x.winners)), JSON.stringify(BY_SCALE_WINNERS.slice()), 'byScale winners order');
for (const row of r.byScale) {
  const e = BY[row.winners];
  eq(row.perMonth, e.perMonth, `byScale ${row.winners} · perMonth`);
  eq(row.perYear,  e.perYear,  `byScale ${row.winners} · perYear`);
  eq(row.mustTest, e.mustTest, `byScale ${row.winners} · mustTest`);
  eq(row.testBurn, e.testBurn, `byScale ${row.winners} · testBurn`);
  eq(row.netYear1, e.netYear1, `byScale ${row.winners} · netYear1`);
}

// ── clamp ≥0 + chia-0 an toàn ────────────────────────────────────────────────
const zeroWin = computeRevenue({ ...DEFAULT, winPct: 0 });
eq(zeroWin.mustTest, 0, 'winPct 0 → mustTest 0 (no div-by-0)');
eq(zeroWin.losers,   0, 'winPct 0 → losers clamped 0');
eq(zeroWin.testBurn, 0, 'winPct 0 → testBurn 0');
const zeroDay = computeRevenue({ ...DEFAULT, winners: 0 });
eq(zeroDay.perDay,  0, 'winners 0 → perDay 0');
eq(zeroDay.payback, Infinity, 'perDay 0 → payback Infinity (call-site renders —)');
const neg = computeRevenue({ winners: -5, profitOrder: -1, ordersDay: -1, winPct: -1, testBudget: -1 });
eq(neg.perDay,   0, 'negative inputs clamped → perDay 0');
eq(neg.perMonth, 0, 'negative inputs clamped → perMonth 0');

console.log(`\nkt-estimator-revenue: ${pass} pass / ${fail} fail`);
