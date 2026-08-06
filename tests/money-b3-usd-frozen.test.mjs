// money/B3 (2026-08-06) · computeUsdFrozen otherCost + cancelledAt reset tests.
// Anchor: docs/BILLING_CANON.md §2c/§4c. plans/20260806-money-hotfix/EXECUTOR_PROMPTS.md §2b · B3.3.
//
// Test:
//   [T1] computeUsdFrozen với native.otherCost != null · rate=1 (USD)
//        → netCost = spend + otherCost + adj + fees. Dùng số THẬT CID 462 (41,963,393).
//   [T2] computeUsdFrozen với native.otherCost undefined (ext CŨ)
//        → không throw, netCost = spend + adj + fees (parity behavior cũ).
//   [T3] computeUsdFrozen 3 field USD mới đều tính đúng · rate = 4e-5 (VND→USD).
//   [T4] Reset cancelledAt logic (B3.3) · state-machine simulation.
//
// Chạy: node lucky-crm/tests/money-b3-usd-frozen.test.mjs

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function close(actual, expected, eps, msg) {
  const d = Math.abs(actual - expected);
  if (d <= eps) ok(`${msg} (${actual} ≈ ${expected}, Δ=${d})`);
  else bad(`${msg} expected ${expected} ±${eps}, got ${actual}, diff ${d}`);
}
function truthy(v, msg) { if (v) ok(msg); else bad(`${msg} expected truthy, got ${JSON.stringify(v)}`); }
function isNull(v, msg) { if (v === null) ok(msg); else bad(`${msg} expected null, got ${JSON.stringify(v)}`); }

// ─── Inline mirror `computeUsdFrozen` (chỉ phần compute · bỏ Wise fetch async).
// Anchor: lucky-crm/src/lib/sync-upsert.ts:15-92.
function computeUsdFrozenMirror(native, rate) {
  const spend = native.spendTotal;
  const other = native.otherCost ?? null;
  const adj = native.adjustmentTotal;
  const fees = native.feesTotal;
  const parts = [spend, other, adj, fees];
  const netCost = parts.some((x) => x != null)
    ? parts.reduce((a, b) => a + (b || 0), 0)
    : null;
  const mul = (v) => (v != null && rate != null) ? Number((v * rate).toFixed(6)) : null;
  return {
    spendTotalUsd:       mul(spend),
    balanceAmountUsd:    mul(native.balanceAmount),
    paymentsTotalUsd:    mul(native.paymentsTotal),
    startingBalanceUsd:  mul(native.startingBalance),
    feesTotalUsd:        mul(fees),
    adjustmentTotalUsd:  mul(adj),
    netCostUsd:          mul(netCost),
    otherCostUsd:        mul(other),
    paymentsGrossUsd:    mul(native.paymentsGross ?? null),
    paymentsRefundedUsd: mul(native.paymentsRefunded ?? null),
    _netCostNative:      netCost,
  };
}

console.log('=== money/B3 · computeUsdFrozen · otherCost + regression ===\n');

// ─────────────────────────────────────────────────────────────────────
// [T1] otherCost != null · rate=1 · netCost = 41,963,393 (CID 462 kỳ 2025-10)
console.log('[T1] otherCost != null · rate=1 · CID 462 kỳ 2025-10 · netCost = 41,963,393');
const native462 = {
  spendTotal: 0,
  otherCost: 39624903.90603,
  adjustmentTotal: -624472.90603,
  feesTotal: 2962962,
  paymentsTotal: 40000000,      // đã normalizePaymentsSign server-side
  paymentsGross: 40000000,
  paymentsRefunded: 0,
  startingBalance: -17256360,
  balanceAmount: -15292967,
};
const u462 = computeUsdFrozenMirror(native462, 1);
close(u462._netCostNative, 41963393, 0.01, '🎯 netCost native = spend + otherCost + adj + fees');
close(u462.netCostUsd,     41963393, 0.01, '🎯 netCostUsd (rate=1) = 41,963,393');
close(u462.spendTotalUsd,  0, 0.01, 'spendTotalUsd');
close(u462.otherCostUsd,   39624903.90603, 0.01, '🎯 otherCostUsd tính đúng · != null');
close(u462.adjustmentTotalUsd, -624472.90603, 0.01, 'adjustmentTotalUsd');
close(u462.feesTotalUsd,   2962962, 0.01, 'feesTotalUsd');
close(u462.paymentsTotalUsd, 40000000, 0.01, 'paymentsTotalUsd (normalized positive)');
close(u462.paymentsGrossUsd, 40000000, 0.01, '🎯 paymentsGrossUsd');
close(u462.paymentsRefundedUsd, 0, 0.01, '🎯 paymentsRefundedUsd = 0');
close(u462.balanceAmountUsd, -15292967, 0.01, 'balanceAmountUsd (âm = còn dư/nợ theo hướng)');
close(u462.startingBalanceUsd, -17256360, 0.01, 'startingBalanceUsd');

// ─────────────────────────────────────────────────────────────────────
// [T2] Regression · ext CŨ · native.otherCost undefined → không throw
console.log('\n[T2] Regression · ext CŨ · native.otherCost undefined → parity');
const nativeOld = {
  spendTotal: 11413,
  // KHÔNG có otherCost
  adjustmentTotal: 0,
  feesTotal: 158,
  paymentsTotal: 0,
  // KHÔNG có paymentsGross/paymentsRefunded
  startingBalance: 0,
  balanceAmount: 11571,
};
let uOld = null, threwErr = null;
try {
  uOld = computeUsdFrozenMirror(nativeOld, 1);
} catch (e) {
  threwErr = e;
}
isNull(threwErr, 'không throw khi otherCost/gross/refunded undefined');
close(uOld._netCostNative, 11571, 0.01, '🎯 netCost = spend + adj + fees (parity behavior cũ)');
close(uOld.netCostUsd,     11571, 0.01, 'netCostUsd');
isNull(uOld.otherCostUsd,        '🎯 otherCostUsd = null (ext cũ)');
isNull(uOld.paymentsGrossUsd,    '🎯 paymentsGrossUsd = null (ext cũ)');
isNull(uOld.paymentsRefundedUsd, '🎯 paymentsRefundedUsd = null (ext cũ)');
close(uOld.spendTotalUsd, 11413, 0.01, 'spendTotalUsd (field cũ vẫn tính)');
close(uOld.feesTotalUsd, 158, 0.01, 'feesTotalUsd (field cũ vẫn tính)');

// ─────────────────────────────────────────────────────────────────────
// [T3] Rate ≠ 1 · VND→USD · 6 số USD tất cả tính đúng
console.log('\n[T3] rate=4e-5 · VND→USD · frozen tất cả 6 USD');
const rateVndUsd = 4e-5; // 25,000 VND/USD (xấp xỉ)
const u462usd = computeUsdFrozenMirror(native462, rateVndUsd);
close(u462usd.netCostUsd,     41963393 * rateVndUsd, 0.01, 'netCostUsd = 41.96tr × 4e-5 ≈ $1678');
close(u462usd.otherCostUsd,   39624903.90603 * rateVndUsd, 0.01, 'otherCostUsd tính rate ok');
close(u462usd.paymentsGrossUsd, 40000000 * rateVndUsd, 0.01, 'paymentsGrossUsd tính rate ok');
close(u462usd.paymentsRefundedUsd, 0, 0.01, 'paymentsRefundedUsd = 0 (dù rate)');

// ─────────────────────────────────────────────────────────────────────
// [T4] Reset cancelledAt (B3.3) · state-machine
console.log('\n[T4] Reset cancelledAt (B3.3) state-machine');

// Mirror logic B3.3 trong sync-upsert.ts.
function cancelledAtLogic(status, computed) {
  const isCancelled = status === 'CANCELLED' || status === 'CANCELED' || computed === 'CANCELLED';
  const isAliveAgain = status === 'ACTIVE' || status === 'ENABLED' || computed === 'OK';
  if (isCancelled) return 'COALESCE'; // giữ giá trị cũ hoặc set NOW nếu null
  if (isAliveAgain) return 'RESET_NULL'; // xoá về null
  return 'UNCHANGED'; // status khác (LIMITED, PAUSED, SUSPENDED, ...) → giữ nguyên
}

// Chu kỳ 1: CANCELLED
eq(cancelledAtLogic('CANCELLED', 'CANCELLED'), 'COALESCE', 'status=CANCELLED → COALESCE (set nếu null)');
// Chu kỳ 2: unban → ACTIVE
eq(cancelledAtLogic('ACTIVE', 'OK'), 'RESET_NULL', '🎯 status=ACTIVE → RESET NULL (chu kỳ mới đếm lại từ 0)');
// Chu kỳ 3: ENABLED (Google Ads alias) → cũng reset
eq(cancelledAtLogic('ENABLED', 'OK'), 'RESET_NULL', 'status=ENABLED → RESET NULL');
// Chu kỳ 4: cancel lần nữa → COALESCE lại
eq(cancelledAtLogic('CANCELED', 'CANCELLED'), 'COALESCE', 'status=CANCELED (US spelling) → COALESCE');
// Nhánh không đụng:
eq(cancelledAtLogic('SUSPENDED', 'SUSPENDED'), 'UNCHANGED', 'status=SUSPENDED → không đụng cancelledAt');
eq(cancelledAtLogic('LIMITED', 'LIMITED'), 'UNCHANGED', 'status=LIMITED → không đụng cancelledAt');
eq(cancelledAtLogic('PAUSED', 'PAUSED'), 'UNCHANGED', 'status=PAUSED → không đụng cancelledAt');
eq(cancelledAtLogic(null, 'NO_DATA'), 'UNCHANGED', 'status=null NO_DATA → không đụng cancelledAt');

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`);
if (fail > 0) process.exit(1);
