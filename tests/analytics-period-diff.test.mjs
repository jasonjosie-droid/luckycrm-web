// Analytics Hub · Phase B · period-diff helpers.
// K8a · K10 · K10-FIX-1 (2026-08-15) — 3 wrapper picker (spend/netCost/payments)
// đều gọi thẳng `pickLatestBefore` ở `src/lib/analytics/pick-prev.mjs`. Test này
// import chính `.mjs` (không mirror) để đo HÀNG THẬT — sửa biên `t <= fromMs`
// ⇒ ĐỎ ngay (trước FIX là mirror đo bản chép, sửa source không kêu).
// §N6 · D31 — cash + accrual đều cùng hệ 2 vế; CẤM fallback totalSpendAmountUsd.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pickLatestBefore } from '../src/lib/analytics/pick-prev.mjs';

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

console.log('\n▶ analytics-period-diff (D31 · K10-FIX-1)');

const src = readFileSync(resolve(process.cwd(), 'src/lib/analytics/period-diff.ts'), 'utf8');
if (src.includes('D31') && src.includes('§N6')) ok('anchor D31 · §N6 (CANON v2 · luật ghép hệ)');
else bad('missing D31/§N6 anchor');
if (src.includes('export function sumPeriodDiff')) ok('exports sumPeriodDiff');
else bad('missing sumPeriodDiff export');

// ═════════════════════════════════════════════════════════════════════════
// §1 · pickLatestBefore trực tiếp — 4 ca × 3 field. HÀNG THẬT (không mirror).
// Đây là LẦN ĐẦU 2 picker `netCostUsd`/`paymentsTotalUsd` có test hành vi.
// Trước FIX: mirror inline chỉ đo bản chép của `pickPrevBaseline`.
// ═════════════════════════════════════════════════════════════════════════

const readSpend    = (s) => s.totalSpendAmountUsd;
const readNetCost  = (s) => s.netCostUsd;
const readPayments = (s) => s.paymentsTotalUsd;

console.log('\n▪ pickLatestBefore · read = s.totalSpendAmountUsd (legacy · pickPrevBaseline)');
{
  const from = new Date('2026-08-01T00:00:00Z');
  const snaps = [
    { capturedAt: new Date('2026-07-15T00:00:00Z'), totalSpendAmountUsd: 100 },
    { capturedAt: new Date('2026-08-01T00:00:00Z'), totalSpendAmountUsd: 150 },
    { capturedAt: new Date('2026-08-05T00:00:00Z'), totalSpendAmountUsd: 200 },
  ];
  near(pickLatestBefore(snaps, from, readSpend), 150, 1e-9, 'latest snapshot before OR at :from');
  eq(pickLatestBefore([], from, readSpend), null, 'empty snapshots → null');
  eq(pickLatestBefore([{ capturedAt: new Date('2026-08-10T00:00:00Z'), totalSpendAmountUsd: 50 }], from, readSpend), null, 'all snapshots after :from → null');
  eq(pickLatestBefore([{ capturedAt: new Date('2026-07-10T00:00:00Z'), totalSpendAmountUsd: null }], from, readSpend), null, 'null value skipped');
}

console.log('\n▪ pickLatestBefore · read = s.netCostUsd (K8a · pickPrevNetCostBaseline)');
{
  const from = new Date('2026-08-01T00:00:00Z');
  const snaps = [
    { capturedAt: new Date('2026-07-15T00:00:00Z'), netCostUsd: 100 },
    { capturedAt: new Date('2026-08-01T00:00:00Z'), netCostUsd: 150 },
    { capturedAt: new Date('2026-08-05T00:00:00Z'), netCostUsd: 200 },
  ];
  near(pickLatestBefore(snaps, from, readNetCost), 150, 1e-9, 'latest snapshot before OR at :from');
  eq(pickLatestBefore([], from, readNetCost), null, 'empty snapshots → null');
  eq(pickLatestBefore([{ capturedAt: new Date('2026-08-10T00:00:00Z'), netCostUsd: 50 }], from, readNetCost), null, 'all snapshots after :from → null');
  eq(pickLatestBefore([{ capturedAt: new Date('2026-07-10T00:00:00Z'), netCostUsd: null }], from, readNetCost), null, 'null value skipped');
}

console.log('\n▪ pickLatestBefore · read = s.paymentsTotalUsd (K10 · pickPrevPaymentsBaseline)');
{
  const from = new Date('2026-08-01T00:00:00Z');
  const snaps = [
    { capturedAt: new Date('2026-07-15T00:00:00Z'), paymentsTotalUsd: 100 },
    { capturedAt: new Date('2026-08-01T00:00:00Z'), paymentsTotalUsd: 150 },
    { capturedAt: new Date('2026-08-05T00:00:00Z'), paymentsTotalUsd: 200 },
  ];
  near(pickLatestBefore(snaps, from, readPayments), 150, 1e-9, 'latest snapshot before OR at :from');
  eq(pickLatestBefore([], from, readPayments), null, 'empty snapshots → null');
  eq(pickLatestBefore([{ capturedAt: new Date('2026-08-10T00:00:00Z'), paymentsTotalUsd: 50 }], from, readPayments), null, 'all snapshots after :from → null');
  eq(pickLatestBefore([{ capturedAt: new Date('2026-07-10T00:00:00Z'), paymentsTotalUsd: null }], from, readPayments), null, 'null value skipped');
}

// ═════════════════════════════════════════════════════════════════════════
// §2 · sumPeriodDiff — mirror giữ nguyên. Nhánh legacy đang còn thật trong
// source (fallback `d31Active=false`); K8a `(d4)(d5)(d6)` neo nhánh D31 vào
// source thật ở guard nó. Ngoài phạm vi FIX này.
// HF-1 (D208 · 23/08) · output field rename totalAdsUsd → netCostAccrualUsd
// (grain per-period). Mirror + assertions cập nhật theo shape source mới.
// ═════════════════════════════════════════════════════════════════════════

function sumPeriodDiff(rows) {
  let totalPay = 0, netCostAccrual = 0;
  for (const r of rows) {
    const base = r.prevBaselineUsd ?? 0;
    const pd = r.currCashUsd - base;
    const ad = r.currAdsUsd - base;
    if (Number.isFinite(pd) && pd > 0) totalPay += pd;
    if (Number.isFinite(ad) && ad > 0) netCostAccrual += ad;
  }
  return { totalPayUsd: totalPay, netCostAccrualUsd: netCostAccrual };
}

console.log('\n▪ sumPeriodDiff · cash-side baseline for both');
{
  const rows = [
    { accountId: 1, currCashUsd: 500, currAdsUsd: 600, prevBaselineUsd: 400 },
    { accountId: 2, currCashUsd: 200, currAdsUsd: 250, prevBaselineUsd: 150 },
  ];
  eq(sumPeriodDiff(rows), { totalPayUsd: 100 + 50, netCostAccrualUsd: 200 + 100 }, 'diff per CID summed');
}

console.log('\n▪ sumPeriodDiff · null prevBaseline → 0 baseline');
{
  const rows = [{ accountId: 1, currCashUsd: 500, currAdsUsd: 500, prevBaselineUsd: null }];
  eq(sumPeriodDiff(rows), { totalPayUsd: 500, netCostAccrualUsd: 500 }, 'null baseline defaults to 0');
}

console.log('\n▪ sumPeriodDiff · negative diff clamped to 0 (refund/adjust)');
{
  const rows = [{ accountId: 1, currCashUsd: 100, currAdsUsd: 100, prevBaselineUsd: 200 }];
  eq(sumPeriodDiff(rows), { totalPayUsd: 0, netCostAccrualUsd: 0 }, 'currCash < prev → clamp to 0');
}

console.log('\n▪ sumPeriodDiff · empty rows → 0/0');
eq(sumPeriodDiff([]), { totalPayUsd: 0, netCostAccrualUsd: 0 }, 'empty → all zero');

console.log(`\n→ period-diff.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
