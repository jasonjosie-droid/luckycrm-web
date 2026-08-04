// Analytics Hub · Phase B · period-diff helpers.
// Jason Option A (2026-08-05) — cash-side baseline for BOTH cash + accrual.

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

console.log('\n▶ analytics-period-diff (Phase B · Jason Option A)');

const src = readFileSync(resolve(process.cwd(), 'src/lib/analytics/period-diff.ts'), 'utf8');
if (src.includes('Option A') || src.includes('cash-side baseline')) ok('anchor Option A cash-side baseline');
else bad('missing Option A anchor');
if (src.includes('export function sumPeriodDiff') && src.includes('export function pickPrevBaseline')) ok('exports both helpers');
else bad('missing helper exports');

// Pure-JS mirror.
function pickPrevBaseline(snapshots, from) {
  const fromMs = from.getTime();
  let best = null, bestT = -Infinity;
  for (const s of snapshots) {
    const t = s.capturedAt.getTime();
    if (t <= fromMs && t > bestT && s.totalSpendAmountUsd != null) {
      bestT = t;
      best = s.totalSpendAmountUsd;
    }
  }
  return best;
}
function sumPeriodDiff(rows) {
  let totalPay = 0, totalAds = 0;
  for (const r of rows) {
    const base = r.prevBaselineUsd ?? 0;
    const pd = r.currCashUsd - base;
    const ad = r.currAdsUsd - base;
    if (Number.isFinite(pd) && pd > 0) totalPay += pd;
    if (Number.isFinite(ad) && ad > 0) totalAds += ad;
  }
  return { totalPayUsd: totalPay, totalAdsUsd: totalAds };
}

console.log('\n▪ pickPrevBaseline');
{
  const from = new Date('2026-08-01T00:00:00Z');
  const snaps = [
    { capturedAt: new Date('2026-07-15T00:00:00Z'), totalSpendAmountUsd: 100 },
    { capturedAt: new Date('2026-07-30T00:00:00Z'), totalSpendAmountUsd: 150 },
    { capturedAt: new Date('2026-08-05T00:00:00Z'), totalSpendAmountUsd: 200 },
  ];
  near(pickPrevBaseline(snaps, from), 150, 1e-9, 'latest snapshot before OR at :from');
  eq(pickPrevBaseline([], from), null, 'empty snapshots → null');
  eq(pickPrevBaseline([{ capturedAt: new Date('2026-08-10T00:00:00Z'), totalSpendAmountUsd: 50 }], from), null, 'all snapshots after :from → null');
  eq(pickPrevBaseline([{ capturedAt: new Date('2026-07-10T00:00:00Z'), totalSpendAmountUsd: null }], from), null, 'null USD skipped');
}

console.log('\n▪ sumPeriodDiff · cash-side baseline for both');
{
  const rows = [
    { accountId: 1, currCashUsd: 500, currAdsUsd: 600, prevBaselineUsd: 400 },
    { accountId: 2, currCashUsd: 200, currAdsUsd: 250, prevBaselineUsd: 150 },
  ];
  eq(sumPeriodDiff(rows), { totalPayUsd: 100 + 50, totalAdsUsd: 200 + 100 }, 'diff per CID summed');
}

console.log('\n▪ sumPeriodDiff · null prevBaseline → 0 baseline');
{
  const rows = [{ accountId: 1, currCashUsd: 500, currAdsUsd: 500, prevBaselineUsd: null }];
  eq(sumPeriodDiff(rows), { totalPayUsd: 500, totalAdsUsd: 500 }, 'null baseline defaults to 0');
}

console.log('\n▪ sumPeriodDiff · negative diff clamped to 0 (refund/adjust)');
{
  const rows = [{ accountId: 1, currCashUsd: 100, currAdsUsd: 100, prevBaselineUsd: 200 }];
  eq(sumPeriodDiff(rows), { totalPayUsd: 0, totalAdsUsd: 0 }, 'currCash < prev → clamp to 0');
}

console.log('\n▪ sumPeriodDiff · empty rows → 0/0');
eq(sumPeriodDiff([]), { totalPayUsd: 0, totalAdsUsd: 0 }, 'empty → all zero');

console.log(`\n→ period-diff.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
