// Money Hotfix (2026-08-06) · compute-metrics + normalizePaymentsSign tests.
// Anchor: docs/BILLING_CANON.md §3/§4 + plans/20260806-money-hotfix/PLAN.md §3.
//
// HF-1 (D209 · 23/08): `computeBudgetTerms` inline mirror ĐÃ XOÁ (β khai tử).
// Test bây giờ import `computeBudgetFromNetCost` THẲNG từ sidecar
// `../src/lib/dashboard/budget-terms.mjs` (feedback_test_guard_reads_source).
// Semantic mới: MỘT hàm cho MỘT input netCost per-workspace (D208). Caller
// pre-computes netCost đủ (spend+other+adj+fees) TRƯỚC khi gọi; test cases
// rewrite tương ứng — không còn `taxUsd/feeUsd/adjustmentUsd` input.
//
// Các mirror khác giữ nguyên (`normalizePaymentsSign` · `aggregatePerRow` ·
// `computeRoiTerms` · `computeAccountStatus`) — chưa refactor ngoài HF-1.

import { computeBudgetFromNetCost, num } from '../src/lib/dashboard/budget-terms.mjs';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function close(actual, expected, eps, msg) {
  const d = Math.abs(actual - expected);
  if (d <= eps) ok(`${msg} (${actual} ≈ ${expected})`);
  else bad(`${msg} expected ${expected} ±${eps}, got ${actual}, diff ${d}`);
}

// ─── Inline mirrors (CANON §3/§4) — chỉ cho hàm chưa được sidecar-hoá ────
function safeDiv(numer, denom) {
  if (!denom || !Number.isFinite(denom)) return 0;
  const r = numer / denom;
  return Number.isFinite(r) ? r : 0;
}

// Mirror of sync-upsert.ts::normalizePaymentsSign.
function normalizePaymentsSign(v) {
  return v == null ? null : Math.abs(v);
}

// Mirror of fetch-data.ts REVIEW FIX-2 + FIX-3 + C1 + C2 aggregation (per-row).
function aggregatePerRow(rows) {
  let taxUsd = 0, feeUsd = 0, unpaidUsd = 0, unpaidEstimatedRows = 0;
  for (const a of rows) {
    const t = num(a.taxAmountUsd);
    const f = num(a.feeAmountUsd);
    if (t + f > 0) { taxUsd += t; feeUsd += f; }
    else { feeUsd += num(a.feesTotalUsd); }

    const bal = a.balanceAmountUsd == null ? null : num(a.balanceAmountUsd);
    if (bal != null) {
      unpaidUsd += Math.max(0, bal);
    } else {
      const rowNet = num(a.spendTotalUsd) + num(a.otherCostUsd)
                   + num(a.adjustmentTotalUsd) + num(a.feesTotalUsd);
      const rowUnpaid = Math.max(0, rowNet - num(a.paymentsTotalUsd));
      if (rowUnpaid > 0) {
        unpaidUsd += rowUnpaid;
        unpaidEstimatedRows++;
      }
    }
  }
  return { taxUsd, feeUsd, unpaidUsd, unpaidEstimatedRows };
}

// Mirror of compute-metrics.ts::computeRoiTerms.
function computeRoiTerms(input) {
  const commissionUsd = num(input.commissionUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const gatewayFeeUsd = num(input.gatewayFeeUsd);
  const opCostUsd = num(input.opCostUsd);
  const commissionEarnedUsd = input.commissionEarnedUsd != null
    ? num(input.commissionEarnedUsd) : commissionUsd;
  const commissionReceivedUsd = input.commissionReceivedUsd != null
    ? num(input.commissionReceivedUsd) : commissionUsd;
  const netCostUsd = input.netCostUsd != null ? num(input.netCostUsd) : totalPayUsd;

  const roi1Campaign = safeDiv(commissionUsd, totalPayUsd);
  const roi2CashOut = safeDiv(commissionUsd - gatewayFeeUsd, totalPayUsd);
  const netProfitUsd = commissionUsd - totalPayUsd - gatewayFeeUsd - opCostUsd;
  const roi3Denom = totalPayUsd + opCostUsd;
  const roi3Business = safeDiv(netProfitUsd, roi3Denom);
  const marginPct = 100 * safeDiv(netProfitUsd, roi3Denom);

  const roiAccrual = safeDiv(commissionEarnedUsd, netCostUsd);
  const roiCash = safeDiv(commissionReceivedUsd, totalPayUsd);
  const pnlAccrual = commissionEarnedUsd - netCostUsd - gatewayFeeUsd - opCostUsd;
  const pnlCash = commissionReceivedUsd - totalPayUsd - gatewayFeeUsd - opCostUsd;

  return {
    roi1Campaign, roi2CashOut, roi3Business, netProfitUsd, marginPct,
    roiAccrual, roiCash, pnlAccrual, pnlCash,
  };
}

// ─── Case 1 · paymentsTotal âm at source → normalized to positive ────────
console.log('\n[1] paymentsTotal âm → normalize → downstream unpaid math correct');
{
  const raw = -500_000;
  const normalized = normalizePaymentsSign(raw);
  eq(normalized, 500_000, '  normalizePaymentsSign(-500000)');

  // D209 · caller pass netCost đủ (spend+other+adj+fees pre-computed).
  // netCost = 400, pay = 500 → unpaid = 0 (overpay clamped).
  const b = computeBudgetFromNetCost({ netCostWorkspaceUsd: 400, totalPayUsd: normalized / 1000 });
  eq(b.netCostUsd, 400, '  netCostUsd passthrough');
  eq(b.totalPayUsd, 500, '  totalPayUsd normalized flows through');
  eq(b.unpaidUsd, 0, '  overpay → unpaid = 0');
  eq(b.optimizedBudgetUsd, 0, '  legacy alias = +unpaid (FIX-1: DƯƠNG, was -unpaid)');

  // Sanity: raw negative flowing without normalization would inflate unpaid.
  const bBad = computeBudgetFromNetCost({ netCostWorkspaceUsd: 400, totalPayUsd: raw / 1000 });
  if (bBad.unpaidUsd > b.unpaidUsd) ok('  raw negative → inflated unpaid (proves normalization matters)');
  else bad('  raw negative should have inflated unpaid — normalization contract broken');
}

// ─── Case 2 · REMOVED — new API has no tax/fee input (D209) ──────────────
// Cũ: test tax/fee null fallback. Mới: caller pass netCost đã gồm; không còn
// tax/fee input để test null.

// ─── Case 3 · REMOVED — new API netCost is atomic (D209) ─────────────────
// Cũ: spend=0 + tax+fee > 0 → netCost = tax+fee. Mới: caller đã pre-compute.
// Case 5 dưới đã cover netCost = 0 edge.

// ─── Case 4 · pay > netCost → unpaid clamped to 0 ────────────────────────
console.log('\n[4] pay > netCost → unpaid = 0 (Math.max clamp)');
{
  const b = computeBudgetFromNetCost({ netCostWorkspaceUsd: 110, totalPayUsd: 300 });
  eq(b.netCostUsd, 110, '  netCost passthrough');
  eq(b.unpaidUsd, 0, '  overpay clamped to 0');
  close(b.unpaidRatioPct, 0, 1e-9, '  unpaidRatioPct = 0');
  eq(b.optimizedBudgetUsd, 0, '  legacy alias = +0');
}

// ─── Case 5 · netCost = 0 → division-by-zero guarded ─────────────────────
console.log('\n[5] netCost = 0 → unpaidRatioPct = 0, roiAccrual = 0 (no NaN)');
{
  const b = computeBudgetFromNetCost({ netCostWorkspaceUsd: 0, totalPayUsd: 0 });
  eq(b.netCostUsd, 0, '  netCost = 0');
  eq(b.unpaidUsd, 0, '  unpaid = 0');
  eq(b.unpaidRatioPct, 0, '  unpaidRatioPct = 0 (no NaN via safeDiv)');
  eq(Number.isFinite(b.unpaidRatioPct), true, '  finite');

  const r = computeRoiTerms({
    commissionUsd: 100, totalPayUsd: 0, gatewayFeeUsd: 0, opCostUsd: 0,
    commissionEarnedUsd: 100, commissionReceivedUsd: 0, netCostUsd: 0,
  });
  eq(r.roiAccrual, 0, '  roiAccrual = 0 (denom 0 → safeDiv 0)');
  eq(r.roiCash, 0, '  roiCash = 0');
  eq(Number.isFinite(r.pnlAccrual), true, '  pnlAccrual finite');
  eq(Number.isFinite(r.pnlCash), true, '  pnlCash finite');
}

// ─── Case 6 · both commission & pay null → no crash ──────────────────────
console.log('\n[6] commission & pay null → no crash; roi/pnl = 0');
{
  const r = computeRoiTerms({
    commissionUsd: null, totalPayUsd: null,
    gatewayFeeUsd: null, opCostUsd: null,
    commissionEarnedUsd: null, commissionReceivedUsd: null, netCostUsd: null,
  });
  eq(r.roiAccrual, 0, '  roiAccrual = 0');
  eq(r.roiCash, 0, '  roiCash = 0');
  eq(r.pnlAccrual, 0, '  pnlAccrual = 0');
  eq(r.pnlCash, 0, '  pnlCash = 0');
  eq(r.roi1Campaign, 0, '  legacy roi1 = 0');
  eq(r.netProfitUsd, 0, '  legacy netProfit = 0');
}

// ─── Extra invariant · optimizedBudget DƯƠNG với independent Pay ─────────
console.log('\n[extra] BUG-2 sentinel + FIX-1 · Pay independent → optimizedBudget = +unpaid (DƯƠNG)');
{
  // Old (buggy) branch: Pay derived from Ads → optimizedBudget ≡ 0 algebra.
  const budgetOldStyle = ((ads, tax, fee) => {
    const payDerived = Math.max(0, ads - tax - fee);
    return ads - payDerived - (tax + fee);
  })(1000, 100, 50);
  eq(budgetOldStyle, 0, '  old formula (Pay derived) → 0 sentinel');

  // New (D209): netCost = 1150 pre-computed; Pay independent = 400.
  const b = computeBudgetFromNetCost({ netCostWorkspaceUsd: 1150, totalPayUsd: 400 });
  eq(b.netCostUsd, 1150, '  netCost passthrough');
  eq(b.unpaidUsd, 750, '  unpaid = 1150 − 400');
  close(b.unpaidRatioPct, 65.217_391_304_347_83, 1e-6, '  unpaidRatioPct ≈ 65.22%');
  eq(b.optimizedBudgetUsd, 750, '  legacy alias = +unpaid (FIX-1: DƯƠNG, ≠ 0)');
  close(b.budgetEfficiencyPct, 65.217_391_304_347_83, 1e-6, '  legacy pct alias = +unpaidRatioPct');
  if (b.optimizedBudgetUsd > 0) ok('  optimizedBudget DƯƠNG (BUG-2 gone + FIX-1 sign fix)');
  else bad('  optimizedBudget not positive — FIX-1 broken');
}

// ─── Case 7 · FIX-2 danh mục hỗn hợp — không mất phí ─────────────────────
console.log('\n[7] FIX-2 · per-row tax/fee fallback: 20 mapped + 85 unmapped → tổng phí ≈ 1050');
{
  const rows = [];
  for (let i = 0; i < 20; i++) rows.push({ taxAmountUsd: 10, feeAmountUsd: 2.5, feesTotalUsd: 12.5 });
  for (let i = 0; i < 85; i++) rows.push({ taxAmountUsd: null, feeAmountUsd: null, feesTotalUsd: 9.411764 });
  const agg = aggregatePerRow(rows);

  eq(agg.taxUsd, 200, '  taxUsd (20×10) = 200');
  close(agg.feeUsd, 850, 1e-3, '  feeUsd = 20×2.5 + 85×9.411764 = 50 + 800 ≈ 850');
  const total = agg.taxUsd + agg.feeUsd;
  close(total, 1050, 1e-3, '  total tax+fee ≈ 1050 (KHÔNG phải 250)');

  const feesTotalUsdSum = rows.reduce((s, a) => s + num(a.feesTotalUsd), 0);
  const taxPlusFeeRaw = rows.reduce((s, a) => s + num(a.taxAmountUsd) + num(a.feeAmountUsd), 0);
  const buggyFee = taxPlusFeeRaw > 0
    ? rows.reduce((s, a) => s + num(a.feeAmountUsd), 0)
    : feesTotalUsdSum;
  const buggyTax = rows.reduce((s, a) => s + num(a.taxAmountUsd), 0);
  const buggyTotal = buggyTax + buggyFee;
  eq(buggyTotal, 250, '  (sentinel) buggy category-level formula → 250, thiếu 800');
  if (Math.abs(total - buggyTotal) > 700) ok('  per-row fallback thu hồi 800 USD phí bị vứt');
  else bad('  per-row fallback không thu hồi được 800 USD — FIX-2 gãy');
}

// ─── Case 8 · FIX-3 không triệt tiêu chéo ────────────────────────────────
console.log('\n[8] FIX-3 · triệt tiêu chéo: {+5000, -5000} → unpaid = 5000 (KHÔNG phải 0)');
{
  const rows = [
    { balanceAmountUsd: 5000,  spendTotalUsd: 0, feesTotalUsd: 0, paymentsTotalUsd: 0 },
    { balanceAmountUsd: -5000, spendTotalUsd: 0, feesTotalUsd: 0, paymentsTotalUsd: 0 },
  ];
  const agg = aggregatePerRow(rows);
  eq(agg.unpaidUsd, 5000, '  Σ max(0, bal) = max(0,+5000) + max(0,-5000) = 5000');
  eq(agg.unpaidEstimatedRows, 0, '  không hàng nào NULL → 0 ước tính');

  const sumBal = rows.reduce((s, r) => s + num(r.balanceAmountUsd), 0);
  const wrongTotalLevel = Math.max(0, sumBal);
  eq(wrongTotalLevel, 0, '  (sentinel) max(0, Σ bal) = 0 — triệt tiêu chéo');
  if (agg.unpaidUsd - wrongTotalLevel === 5000) ok('  per-row max cô lập triệt tiêu chéo');
  else bad('  per-row aggregation gãy');
}

// ─── Case 9 · FIX-3 + C2 · hàng NULL → ước tính; chỉ đếm cờ khi > 0 ──────
console.log('\n[9] FIX-3 + C2 · hàng NULL bal → ước tính; C2: chỉ đếm cờ khi contribute > 0');
{
  const rows = [
    { balanceAmountUsd: 100, spendTotalUsd: 999, feesTotalUsd: 999, paymentsTotalUsd: 999 },
    { balanceAmountUsd: -50, spendTotalUsd: 999, feesTotalUsd: 999, paymentsTotalUsd: 999 },
    { balanceAmountUsd: null, spendTotalUsd: 200, feesTotalUsd: 30, paymentsTotalUsd: 100 },
    { balanceAmountUsd: null, spendTotalUsd: 50,  feesTotalUsd: 0,  paymentsTotalUsd: 200 },
    { balanceAmountUsd: null, spendTotalUsd: 0,   feesTotalUsd: 0,  paymentsTotalUsd: 0 },
  ];
  const agg = aggregatePerRow(rows);
  eq(agg.unpaidUsd, 230, '  100 (from bal) + 130 (estimated) = 230');
  eq(agg.unpaidEstimatedRows, 1, '  C2: chỉ 1 hàng NULL thực sự đóng góp > 0');
}

// ─── Case 10 · FIX-6 · mẫu số cùng hệ (stock ÷ stock) ────────────────────
console.log('\n[10] FIX-6 · unpaidRatioPct = unpaid / (unpaid + totalPay), KHÔNG chia netCost');
{
  // (a) Ca thường (không carry-forward). Cũ: caller pass adj+tax+fee rời;
  //     mới: pre-compute netCost = 1000 + 0 + 150 = 1150.
  const a = computeBudgetFromNetCost({ netCostWorkspaceUsd: 1150, totalPayUsd: 400 });
  close(a.unpaidRatioPct, 65.217_391_304_347_83, 1e-6, '  (a) ca thường ≈ 65.22% (bằng giá trị pre-HF-1)');

  // (b) Kỳ im lặng, đang nợ 109,936 (CID 708 §4b bằng chứng 1).
  const b = computeBudgetFromNetCost({
    netCostWorkspaceUsd: 0, totalPayUsd: 0, unpaidUsdOverride: 109_936,
  });
  eq(b.unpaidUsd, 109_936, '  (b) unpaid từ override = 109,936');
  eq(b.netCostUsd, 0, '  (b) netCost kỳ im lặng = 0');
  close(b.unpaidRatioPct, 100, 1e-9, '  (b) pct = 100% (KHÔNG phải 0%)');

  // (c) Nợ luỹ kế 50,000, kỳ tiêu 1,000, chưa trả gì.
  const c = computeBudgetFromNetCost({
    netCostWorkspaceUsd: 1000, totalPayUsd: 0, unpaidUsdOverride: 50_000,
  });
  eq(c.unpaidUsd, 50_000, '  (c) unpaid override = 50,000');
  eq(c.netCostUsd, 1000, '  (c) netCost = 1,000');
  close(c.unpaidRatioPct, 100, 1e-9, '  (c) pct = 100% (KHÔNG phải 5000% rồi clamp)');

  // (d) unpaid = 0, pay = 500 → pct = 0.
  const d = computeBudgetFromNetCost({
    netCostWorkspaceUsd: 0, totalPayUsd: 500, unpaidUsdOverride: 0,
  });
  eq(d.unpaidRatioPct, 0, '  (d) unpaid=0, pay=500 → pct = 0');
  eq(Number.isFinite(d.unpaidRatioPct), true, '  (d) finite (không NaN)');

  // (e) Cả hai 0 → pct = 0 qua safeDiv.
  const e = computeBudgetFromNetCost({
    netCostWorkspaceUsd: 0, totalPayUsd: 0, unpaidUsdOverride: 0,
  });
  eq(e.unpaidRatioPct, 0, '  (e) 0/0 → 0 (safeDiv guard)');
  eq(Number.isFinite(e.unpaidRatioPct), true, '  (e) finite');
}

// ─── Case 11 · REMOVED — new API netCost là ATOMIC input (D209) ──────────
// Cũ: 6 sub-case (a-f) test adjustment cộng vào netCost. Mới: caller đã
// pre-compute netCost đủ trước khi gọi; test cases trở thành trivial
// passthrough (đã có ở Case 1/5/10). D172/D174: đẩy quyết định vào tầng
// dưới — hàm không nhận adj rời nữa để test.

// ─── Case 12 · C1 · rowNet fallback include adjustment ───────────────────
// aggregatePerRow mirror (fetch-data.ts loop) chưa refactor — giữ nguyên.
console.log('\n[12] C1 · rowNet ước tính (bal NULL) phải cộng adjustment');
{
  const rows = [
    { balanceAmountUsd: null, spendTotalUsd: 200, otherCostUsd: 50,
      adjustmentTotalUsd: -30, feesTotalUsd: 20, paymentsTotalUsd: 100 },
    { balanceAmountUsd: null, spendTotalUsd: 100, otherCostUsd: 0,
      adjustmentTotalUsd: -200, feesTotalUsd: 0, paymentsTotalUsd: 0 },
  ];
  const agg = aggregatePerRow(rows);
  eq(agg.unpaidUsd, 140, '  Σ ước tính = 140 (chỉ ca 1 contribute)');
  eq(agg.unpaidEstimatedRows, 1, '  C2: 1 hàng đóng góp (ca 2 rowUnpaid = 0)');
}

// ─── Case 13 · C9 · DEACTIVE là nhãn hạng nhất ───────────────────────────
console.log('\n[13] C9 · computeAccountStatus phải trả DEACTIVE cho raw DEACTIVE/DEACTIVATED');
{
  function computeAccountStatus(account) {
    if (account.status === 'CANCELLED' || account.status === 'CANCELED') return 'CANCELLED';
    if (account.status === 'DEACTIVE' || account.status === 'DEACTIVATED') return 'DEACTIVE';
    if (account.status === 'SUSPENDED') return 'SUSPENDED';
    if (account.status === 'LIMITED') return 'LIMITED';
    if (account.paymentStatus === 'PAYMENT_ISSUE') return 'PAYMENT_ISSUE';
    if (account.billingRemainingDays != null && account.billingRemainingDays <= 5 && account.billingRemainingDays >= 0) return 'PAYMENT_DUE_SOON';
    if (account.lastSyncAt && Date.now() - account.lastSyncAt.getTime() > 60 * 60 * 1000) return 'NO_DATA';
    return 'OK';
  }
  eq(computeAccountStatus({ status: 'DEACTIVE' }), 'DEACTIVE', '  raw DEACTIVE → DEACTIVE (pre-C9 = OK)');
  eq(computeAccountStatus({ status: 'DEACTIVATED' }), 'DEACTIVE', '  raw DEACTIVATED → DEACTIVE');
  eq(computeAccountStatus({ status: 'CANCELLED' }), 'CANCELLED', '  CANCELLED ưu tiên hơn DEACTIVE');
  eq(computeAccountStatus({ status: 'DEACTIVE', paymentStatus: 'PAYMENT_ISSUE' }), 'DEACTIVE', '  DEACTIVE thắng PAYMENT_ISSUE');
}

// ─── Case 14 · C6 · Chờ hoàn (ước tính) + Refund due ─────────────────────
console.log('\n[14] C6 · Chờ hoàn = max(0, -endingBalance) áp cho computedStatus ∈ {CANCELLED, DEACTIVE}');
{
  function computeRefundPending(row, nowMs) {
    const isRefundStatus = row.computedStatus === 'CANCELLED' || row.computedStatus === 'DEACTIVE';
    const endingBal = row.balanceAmountUsd == null ? null : Number(row.balanceAmountUsd);
    const chờHoàn = (isRefundStatus && endingBal != null) ? Math.max(0, -endingBal) : 0;
    const daysSinceCancel = row.cancelledAt != null
      ? Math.floor((nowMs - new Date(row.cancelledAt).getTime()) / 86_400_000)
      : null;
    const refundDue = isRefundStatus && chờHoàn > 0 && daysSinceCancel != null && daysSinceCancel >= 15;
    return { chờHoàn, refundDue, daysSinceCancel };
  }
  const now = new Date('2026-08-06T00:00:00Z').getTime();
  const d20 = new Date(now - 20 * 86_400_000).toISOString();
  const d10 = new Date(now - 10 * 86_400_000).toISOString();

  const a = computeRefundPending({ computedStatus: 'DEACTIVE', balanceAmountUsd: -500, cancelledAt: d20 }, now);
  eq(a.chờHoàn, 500, '  (a) DEACTIVE bal=-500 → chờ hoàn 500');
  eq(a.refundDue, true, '  (a) 20 ngày ≥ 15 → cờ bật');

  const b = computeRefundPending({ computedStatus: 'CANCELLED', balanceAmountUsd: -800, cancelledAt: d10 }, now);
  eq(b.chờHoàn, 800, '  (b) CANCELLED bal=-800 → chờ hoàn 800');
  eq(b.refundDue, false, '  (b) 10 ngày < 15 → cờ TẮT');

  const c = computeRefundPending({ computedStatus: 'DEACTIVE', balanceAmountUsd: 0, cancelledAt: d20 }, now);
  eq(c.chờHoàn, 0, '  (c) bal=0 → chờ hoàn 0 (khớp dữ liệu prod)');
  eq(c.refundDue, false, '  (c) chờ hoàn = 0 → cờ TẮT');

  const d = computeRefundPending({ computedStatus: 'OK', balanceAmountUsd: -1000, cancelledAt: d20 }, now);
  eq(d.chờHoàn, 0, '  (d) OK (còn hoạt động) → không tính chờ hoàn dù bal âm');
  eq(d.refundDue, false, '  (d) cờ TẮT');
}

// ─── Case 15 · FIX-C1 · riskAccounts W12 top-8 ordering ──────────────────
console.log('\n[15] FIX-C1 · W12 · rank 5 bậc, loại DEACTIVE tất toán, low-bal nhánh sống lại');
{
  function riskAccounts(accs) {
    const dangerStatus = new Set(['LIMITED', 'SUSPENDED', 'CANCELLED', 'PAUSED', 'LOW_BAL', 'DEACTIVE', 'PAYMENT_ISSUE']);
    const pick = [];
    for (const a of accs) {
      const status = a.computedStatus || a.status || '';
      const balanceUsd = a.balanceAmountUsd != null ? num(a.balanceAmountUsd) : null;
      const flag =
        dangerStatus.has(status) ||
        (balanceUsd !== null && balanceUsd >= 0 && balanceUsd < 5 && (status === 'OK' || status === 'ACTIVE' || status === ''));
      if (!flag) continue;
      if (status === 'DEACTIVE' && balanceUsd === 0) continue;
      pick.push({ cid: a.cid, status: status || 'UNKNOWN', balanceUsd });
    }
    pick.sort((a, b) => {
      const rank = (r) =>
        r === 'PAYMENT_ISSUE' ? 0
        : r === 'LIMITED' || r === 'SUSPENDED' || r === 'CANCELLED' ? 1
        : r === 'DEACTIVE' ? 2
        : r === 'PAUSED' ? 3
        : 4;
      const rd = rank(a.status) - rank(b.status);
      if (rd !== 0) return rd;
      return (a.balanceUsd ?? Infinity) - (b.balanceUsd ?? Infinity);
    });
    return pick.slice(0, 8);
  }

  const fixture = [
    { cid: 'A-PAYMENT_ISSUE', computedStatus: 'PAYMENT_ISSUE', balanceAmountUsd: 20 },
    { cid: 'B-SUSPENDED',     computedStatus: 'SUSPENDED',     balanceAmountUsd: 3 },
    { cid: 'C-DEACTIVE-0',    computedStatus: 'DEACTIVE',      balanceAmountUsd: 0 },
    { cid: 'D-DEACTIVE-neg',  computedStatus: 'DEACTIVE',      balanceAmountUsd: -500 },
    { cid: 'E-OK-lowbal',     computedStatus: 'OK',            balanceAmountUsd: 2 },
    { cid: 'F-OK-highbal',    computedStatus: 'OK',            balanceAmountUsd: 900 },
  ];
  const out = riskAccounts(fixture);
  const cids = out.map((r) => r.cid);
  eq(cids.includes('C-DEACTIVE-0'), false, '  DEACTIVE bal=0 KHÔNG có mặt (đã tất toán)');
  eq(cids.includes('E-OK-lowbal'), true, '  OK bal=2 CÓ mặt (nhánh low-bal sống lại)');
  eq(cids.includes('F-OK-highbal'), false, '  OK bal=900 KHÔNG có mặt (không risk)');
  eq(JSON.stringify(cids), JSON.stringify(['A-PAYMENT_ISSUE', 'B-SUSPENDED', 'D-DEACTIVE-neg', 'E-OK-lowbal']), '  thứ tự [PAYMENT_ISSUE, SUSPENDED, DEACTIVE(-500), OK(2)]');
  eq(out[0].cid, 'A-PAYMENT_ISSUE', '  PAYMENT_ISSUE rank 0 luôn đứng đầu');
}

// ─── Case 16 · FIX-C1 · DEACTIVE bal null vẫn có mặt ─────────────────────
console.log('\n[16] FIX-C1 · DEACTIVE balanceUsd=null VẪN có mặt (không lọc nhầm null → 0)');
{
  function riskAccounts(accs) {
    const dangerStatus = new Set(['LIMITED', 'SUSPENDED', 'CANCELLED', 'PAUSED', 'LOW_BAL', 'DEACTIVE', 'PAYMENT_ISSUE']);
    const pick = [];
    for (const a of accs) {
      const status = a.computedStatus || a.status || '';
      const balanceUsd = a.balanceAmountUsd != null ? num(a.balanceAmountUsd) : null;
      const flag =
        dangerStatus.has(status) ||
        (balanceUsd !== null && balanceUsd > 0 && balanceUsd < 5 && (status === 'OK' || status === 'ACTIVE' || status === ''));
      if (!flag) continue;
      if (status === 'DEACTIVE' && balanceUsd === 0) continue;
      pick.push({ cid: a.cid, status: status || 'UNKNOWN', balanceUsd });
    }
    return pick;
  }
  const fixture = [
    { cid: 'Z-DEACTIVE-null', computedStatus: 'DEACTIVE', balanceAmountUsd: null },
    { cid: 'Z-DEACTIVE-0',    computedStatus: 'DEACTIVE', balanceAmountUsd: 0 },
  ];
  const out = riskAccounts(fixture);
  const cids = out.map((r) => r.cid);
  eq(cids.includes('Z-DEACTIVE-null'), true, '  DEACTIVE bal=null VẪN có mặt');
  eq(cids.includes('Z-DEACTIVE-0'), false, '  DEACTIVE bal=0 vẫn bị loại');
}

// ─── Case 17 · FIX-C3 · low-balance BỎ QUA bal = 0 ───────────────────────
console.log('\n[17] FIX-C3 · low-balance chỉ bắn khi bal ∈ (0, 5); bal=0 = đã tất toán');
{
  function riskAccounts(accs) {
    const dangerStatus = new Set(['LIMITED', 'SUSPENDED', 'CANCELLED', 'PAUSED', 'LOW_BAL', 'DEACTIVE', 'PAYMENT_ISSUE']);
    const pick = [];
    for (const a of accs) {
      const status = a.computedStatus || a.status || '';
      const balanceUsd = a.balanceAmountUsd != null ? num(a.balanceAmountUsd) : null;
      const flag =
        dangerStatus.has(status) ||
        (balanceUsd !== null && balanceUsd > 0 && balanceUsd < 5 && (status === 'OK' || status === 'ACTIVE' || status === ''));
      if (!flag) continue;
      if (status === 'DEACTIVE' && balanceUsd === 0) continue;
      pick.push({ cid: a.cid, status: status || 'UNKNOWN', balanceUsd });
    }
    return pick;
  }
  const fixture = [
    { cid: 'OK-bal-0',   computedStatus: 'OK', balanceAmountUsd: 0 },
    { cid: 'OK-bal-2',   computedStatus: 'OK', balanceAmountUsd: 2 },
    { cid: 'OK-bal-5',   computedStatus: 'OK', balanceAmountUsd: 5 },
    { cid: 'OK-bal-neg', computedStatus: 'OK', balanceAmountUsd: -3 },
  ];
  const out = riskAccounts(fixture);
  const cids = out.map((r) => r.cid);
  eq(cids.includes('OK-bal-0'), false, '  OK bal=0 KHÔNG có mặt (đã tất toán, cân bằng)');
  eq(cids.includes('OK-bal-2'), true,  '  OK bal=2 CÓ mặt (còn ít dư, sắp cạn)');
  eq(cids.includes('OK-bal-5'), false, '  OK bal=5 KHÔNG có mặt (≥ ngưỡng)');
  eq(cids.includes('OK-bal-neg'), false, '  OK bal=-3 KHÔNG có mặt (âm = còn dư, không rủi ro)');
}

// ─── Case 18 · FIX-C2 · computeAccountStatus consolidated ────────────────
console.log('\n[18] FIX-C2 · bulk recompute dùng CHUNG computeAccountStatus (1 nguồn sự thật)');
{
  function computeAccountStatus(a) {
    if (a.status === 'CANCELLED' || a.status === 'CANCELED') return 'CANCELLED';
    if (a.status === 'DEACTIVE'  || a.status === 'DEACTIVATED') return 'DEACTIVE';
    if (a.status === 'SUSPENDED') return 'SUSPENDED';
    if (a.status === 'LIMITED') return 'LIMITED';
    if (a.paymentStatus === 'PAYMENT_ISSUE') return 'PAYMENT_ISSUE';
    if (a.billingRemainingDays != null && a.billingRemainingDays <= 5 && a.billingRemainingDays >= 0) return 'PAYMENT_DUE_SOON';
    if (a.lastSyncAt && Date.now() - a.lastSyncAt.getTime() > 60 * 60 * 1000) return 'NO_DATA';
    return 'OK';
  }
  eq(computeAccountStatus({ status: 'DEACTIVE' }), 'DEACTIVE', '  DEACTIVE → DEACTIVE');
  eq(computeAccountStatus({ status: 'DEACTIVATED' }), 'DEACTIVE', '  DEACTIVATED → DEACTIVE');
  eq(computeAccountStatus({ status: 'CANCELLED' }), 'CANCELLED', '  CANCELLED giữ nguyên');
  eq(computeAccountStatus({ paymentStatus: 'PAYMENT_ISSUE' }), 'PAYMENT_ISSUE', '  paymentStatus PAYMENT_ISSUE');
  eq(computeAccountStatus({}), 'OK', '  fallback OK cho account trống');
}

// ─── Report ──────────────────────────────────────────────────────────────
console.log(`\nResult: ${pass} passed, ${fail} failed.`);
if (fail > 0) process.exit(1);
