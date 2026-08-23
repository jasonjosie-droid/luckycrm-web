// Analytics Hub · Phase B · four-tile formula assertions.
// Verbatim from PLAN §6.B.2 · derivation from SPEC, not from code output.
// (Per [[feedback_cook_spec_drift_prevention]].)

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function near(a, b, tol = 1e-9, msg = '') {
  if (Math.abs(a - b) <= tol) ok(msg);
  else bad(`${msg} · expected ${b}, got ${a}`);
}
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(msg);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

console.log('\n▶ analytics-four-tile Phase B assertions (spec-derived)');

// Source-level anchoring (Phase A carry-over: docstring must cite spec).
const src = readFileSync(resolve(process.cwd(), 'src/lib/analytics/four-tile.ts'), 'utf8');
if (src.includes('PLAN §6.B.2')) ok('docstring cites PLAN §6.B.2');
else bad('docstring missing PLAN §6.B.2 anchor');
if (src.includes('D21') && src.includes('FIX-F7')) ok('threshold warning cites D21 + FIX-F7');
else bad('threshold warning missing D21 or FIX-F7 anchor');
if (src.includes("'safe'") && src.includes("'illusion'") && src.includes("'impossible'") && src.includes("'dead'")) {
  ok('4 bucket keys present');
} else {
  bad('missing 4 matrix bucket keys');
}

// ─── Pure-JS mirror of Phase B implementation ──────────────────────────
// Derivation follows PLAN §6.B.2 formula verbatim, NOT code output.
function computeCashPnl({ commissionUsd, totalPayUsd, taxFeeUsd, opCostUsd }) {
  return commissionUsd - totalPayUsd - taxFeeUsd - opCostUsd;
}
function computeAccrualPnl({ commissionUsd, netCostAccrualUsd, taxFeeUsd, opCostUsd }) {
  return commissionUsd - netCostAccrualUsd - taxFeeUsd - opCostUsd;
}
function computeThresholdAdvantage({ netCostAccrualUsd, totalPayUsd }) {
  const advantageUsd = netCostAccrualUsd - totalPayUsd;
  const warning = totalPayUsd > 0 && advantageUsd > 0.80 * totalPayUsd;
  return { advantageUsd, warning };
}
function computeProjectHealthMatrix(rows) {
  const r = { safe: 0, illusion: 0, impossible: 0, dead: 0, total: 0 };
  for (const row of rows) {
    r.total++;
    const c = row.cashPnlUsd >= 0, a = row.accrualPnlUsd >= 0;
    if (c && a) r.safe++;
    else if (c && !a) r.illusion++;
    else if (!c && a) r.impossible++;
    else r.dead++;
  }
  return r;
}

// ─── Cash P&L (SciSpace example verbatim from MDX §2) ──────────────────
console.log('\n▪ Cash P&L (SciSpace)');
near(computeCashPnl({ commissionUsd: 2600, totalPayUsd: 1800, taxFeeUsd: 120, opCostUsd: 200 }), 480, 1e-9, '2600 - 1800 - 120 - 200 = 480');
near(computeCashPnl({ commissionUsd: 0, totalPayUsd: 0, taxFeeUsd: 0, opCostUsd: 0 }), 0, 1e-9, 'all zeros = 0');
near(computeCashPnl({ commissionUsd: 100, totalPayUsd: 200, taxFeeUsd: 0, opCostUsd: 0 }), -100, 1e-9, 'negative loss');

// ─── Accrual P&L ────────────────────────────────────────────────────────
console.log('\n▪ Accrual P&L (SciSpace)');
near(computeAccrualPnl({ commissionUsd: 2600, netCostAccrualUsd: 2100, taxFeeUsd: 120, opCostUsd: 200 }), 180, 1e-9, '2600 - 2100 - 120 - 200 = 180');

// ─── Threshold Advantage + Warning (D21 · FIX-F7) ──────────────────────
console.log('\n▪ Threshold Advantage');
{
  const a = computeThresholdAdvantage({ netCostAccrualUsd: 2100, totalPayUsd: 1800 });
  near(a.advantageUsd, 300, 1e-9, 'advantage = 2100 - 1800');
  eq(a.warning, false, 'SciSpace 300 !> 0.80×1800=1440 → no warning');
}
{
  const a = computeThresholdAdvantage({ netCostAccrualUsd: 1600, totalPayUsd: 1000 });
  near(a.advantageUsd, 600, 1e-9, 'advantage = 600');
  eq(a.warning, false, '600 !> 800 = 0.80×1000');
}
{
  const a = computeThresholdAdvantage({ netCostAccrualUsd: 2000, totalPayUsd: 1000 });
  near(a.advantageUsd, 1000, 1e-9, 'advantage = 1000');
  eq(a.warning, true, '1000 > 800 → WARN');
}
{
  const a = computeThresholdAdvantage({ netCostAccrualUsd: 500, totalPayUsd: 0 });
  near(a.advantageUsd, 500, 1e-9, 'advantage even if pay=0');
  eq(a.warning, false, 'pay=0 blocks warning (no denominator)');
}

// ─── Project Health Matrix 2×2 ──────────────────────────────────────────
console.log('\n▪ Project Health Matrix 2×2');
eq(computeProjectHealthMatrix([]), { safe: 0, illusion: 0, impossible: 0, dead: 0, total: 0 }, 'empty → all zero, total=0');
eq(
  computeProjectHealthMatrix([{ refCode: 'a', cashPnlUsd: 10, accrualPnlUsd: 20 }]),
  { safe: 1, illusion: 0, impossible: 0, dead: 0, total: 1 },
  'both positive → safe',
);
eq(
  computeProjectHealthMatrix([{ refCode: 'a', cashPnlUsd: 10, accrualPnlUsd: -5 }]),
  { safe: 0, illusion: 1, impossible: 0, dead: 0, total: 1 },
  'cash+ accrual- → illusion',
);
eq(
  computeProjectHealthMatrix([{ refCode: 'a', cashPnlUsd: -5, accrualPnlUsd: 10 }]),
  { safe: 0, illusion: 0, impossible: 1, dead: 0, total: 1 },
  'cash- accrual+ → impossible',
);
eq(
  computeProjectHealthMatrix([{ refCode: 'a', cashPnlUsd: -1, accrualPnlUsd: -2 }]),
  { safe: 0, illusion: 0, impossible: 0, dead: 1, total: 1 },
  'both negative → dead',
);
eq(
  computeProjectHealthMatrix([{ refCode: 'a', cashPnlUsd: 0, accrualPnlUsd: 0 }]),
  { safe: 1, illusion: 0, impossible: 0, dead: 0, total: 1 },
  'zero counts as ≥0 → safe',
);
// Mixed set — 4 refCodes one per quadrant.
{
  const m = computeProjectHealthMatrix([
    { refCode: 'A', cashPnlUsd: 10, accrualPnlUsd: 10 },
    { refCode: 'B', cashPnlUsd: 10, accrualPnlUsd: -1 },
    { refCode: 'C', cashPnlUsd: -1, accrualPnlUsd: 10 },
    { refCode: 'D', cashPnlUsd: -1, accrualPnlUsd: -1 },
  ]);
  eq(m, { safe: 1, illusion: 1, impossible: 1, dead: 1, total: 4 }, '4 refCodes one per quadrant');
}

console.log(`\n→ four-tile.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
