// Money Hotfix (2026-08-06) · compute-metrics + normalizePaymentsSign tests.
// Anchor: docs/BILLING_CANON.md §3/§4 + plans/20260806-money-hotfix/PLAN.md §3.
//
// Six required cases:
//   1. paymentsTotal âm at source → normalized to positive
//   2. tax/fee null → falls through (feesTotalUsd handled at fetch-data layer)
//   3. spend = 0 → netCost = tax+fee; unpaid = max(0, that − pay)
//   4. pay > netCost → unpaid = 0 (no overpay flowed to nợ)
//   5. netCost = 0 → unpaidRatioPct = 0 (no NaN); roiAccrual = 0
//   6. both commission & pay null/0 → no crash, roi = 0, pnl = 0
//
// Inline-mirror pattern matches tests/dash-v1-formulas.test.mjs — no build step.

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

// ─── Inline mirrors (CANON §3/§4) ────────────────────────────────────────
function num(v) {
  if (v == null) return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function safeDiv(numer, denom) {
  if (!denom || !Number.isFinite(denom)) return 0;
  const r = numer / denom;
  return Number.isFinite(r) ? r : 0;
}

// Mirror of sync-upsert.ts::normalizePaymentsSign.
function normalizePaymentsSign(v) {
  return v == null ? null : Math.abs(v);
}

// Mirror of compute-metrics.ts::computeBudgetTerms (REVIEW FIX-1 + FIX-3 + FIX-6).
function computeBudgetTerms(input) {
  const totalAdsUsd = num(input.totalAdsUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const taxFeeUsd = num(input.taxUsd) + num(input.feeUsd);
  const netCostUsd = totalAdsUsd + taxFeeUsd;
  // FIX-3 · prefer per-row override; fallback to netCost−pay.
  const unpaidUsd = input.unpaidUsdOverride != null
    ? Math.max(0, num(input.unpaidUsdOverride))
    : Math.max(0, netCostUsd - totalPayUsd);
  // FIX-6 · CANON §5 luật ghép hệ. Mẫu số cùng hệ với tử số (stock+stock).
  const unpaidRatioPct = 100 * safeDiv(unpaidUsd, unpaidUsd + totalPayUsd);
  // FIX-1 · alias DƯƠNG, mirror unpaid* trực tiếp (không còn -unpaid).
  const optimizedBudgetUsd = unpaidUsd;
  const budgetEfficiencyPct = unpaidRatioPct;
  return {
    totalAdsUsd, totalPayUsd, taxFeeUsd,
    netCostUsd, unpaidUsd, unpaidRatioPct,
    optimizedBudgetUsd, budgetEfficiencyPct,
  };
}

// Mirror of fetch-data.ts REVIEW FIX-2 + FIX-3 aggregation (per-row).
// Rows: { taxAmountUsd, feeAmountUsd, feesTotalUsd, balanceAmountUsd, spendTotalUsd, paymentsTotalUsd }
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
      const rowNet = num(a.spendTotalUsd) + num(a.feesTotalUsd);
      unpaidUsd += Math.max(0, rowNet - num(a.paymentsTotalUsd));
      unpaidEstimatedRows++;
    }
  }
  return { taxUsd, feeUsd, unpaidUsd, unpaidEstimatedRows };
}

// Mirror of compute-metrics.ts::computeRoiTerms (2026-08-06 hotfix).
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
  const raw = -500_000; // Google gives negative micros/units
  const normalized = normalizePaymentsSign(raw);
  eq(normalized, 500_000, '  normalizePaymentsSign(-500000)');

  // With normalized positive pay, compute with plausible numbers.
  // netCost = 400, pay = 500 → unpaid = 0, pnl = comm − netCost − fees.
  const b = computeBudgetTerms({ totalAdsUsd: 400, totalPayUsd: normalized / 1000, taxUsd: 0, feeUsd: 0 });
  eq(b.totalAdsUsd, 400, '  totalAdsUsd');
  eq(b.totalPayUsd, 500, '  totalPayUsd normalized flows through');
  eq(b.unpaidUsd, 0, '  overpay → unpaid = 0');
  eq(b.optimizedBudgetUsd, 0, '  legacy alias = +unpaid (FIX-1: DƯƠNG, was -unpaid)');

  // Sanity: the OLD buggy branch (Pay derived from Ads) would yield unpaid ≡ 0
  // regardless of dấu. The new branch relies on Pay being independent — if we
  // fed the RAW negative through without normalization, netCost > totalPay is
  // trivially true and unpaid explodes. Guard that:
  const bBad = computeBudgetTerms({ totalAdsUsd: 400, totalPayUsd: raw / 1000, taxUsd: 0, feeUsd: 0 });
  if (bBad.unpaidUsd > b.unpaidUsd) ok('  raw negative → inflated unpaid (proves normalization matters)');
  else bad('  raw negative should have inflated unpaid — normalization contract broken');
}

// ─── Case 2 · tax/fee null → falls through (0), no crash ─────────────────
console.log('\n[2] tax/fee null (as passed here: 0) → falls through cleanly');
{
  // Note: The fetch-data layer falls back to feesTotalUsd when tax/fee are
  // NULL in DB (see PLAN §3 R6). computeBudgetTerms itself receives numbers
  // (or null via num()->0). Test both null and 0.
  const b1 = computeBudgetTerms({ totalAdsUsd: 100, totalPayUsd: 50, taxUsd: null, feeUsd: null });
  eq(b1.taxFeeUsd, 0, '  null tax/fee → taxFeeUsd = 0');
  eq(b1.netCostUsd, 100, '  netCost = ads (tax+fee = 0)');
  eq(b1.unpaidUsd, 50, '  unpaid = 100 − 50');
  close(b1.unpaidRatioPct, 50, 1e-9, '  unpaidRatioPct = 50%');

  const b2 = computeBudgetTerms({ totalAdsUsd: 100, totalPayUsd: 50, taxUsd: 0, feeUsd: 0 });
  eq(b2.netCostUsd, b1.netCostUsd, '  0 and null equivalent for compute');
}

// ─── Case 3 · spend = 0 (no ads yet, but tax/fee may still exist) ────────
console.log('\n[3] spend = 0 → netCost = tax+fee; unpaid follows pay');
{
  const b = computeBudgetTerms({ totalAdsUsd: 0, totalPayUsd: 15, taxUsd: 10, feeUsd: 5 });
  eq(b.netCostUsd, 15, '  netCost = 0 + 10 + 5');
  eq(b.unpaidUsd, 0, '  pay 15 covers netCost 15 exactly → 0');
  close(b.unpaidRatioPct, 0, 1e-9, '  unpaidRatioPct = 0 (paid exactly)');

  const b2 = computeBudgetTerms({ totalAdsUsd: 0, totalPayUsd: 5, taxUsd: 10, feeUsd: 5 });
  eq(b2.unpaidUsd, 10, '  underpay → unpaid = 15 − 5');
  close(b2.unpaidRatioPct, 66.666_666_666_666_67, 1e-6, '  unpaidRatioPct ≈ 66.67%');
}

// ─── Case 4 · pay > netCost → unpaid clamped to 0 (no negative debt) ─────
console.log('\n[4] pay > netCost → unpaid = 0');
{
  const b = computeBudgetTerms({ totalAdsUsd: 100, totalPayUsd: 300, taxUsd: 5, feeUsd: 5 });
  // netCost = 110, pay = 300 → they overpaid (prepaid credit).
  eq(b.netCostUsd, 110, '  netCost = 100 + 10');
  eq(b.unpaidUsd, 0, '  overpay clamped to 0 (Math.max)');
  close(b.unpaidRatioPct, 0, 1e-9, '  unpaidRatioPct = 0');
  eq(b.optimizedBudgetUsd, 0, '  legacy alias = +0 (FIX-1)');
}

// ─── Case 5 · netCost = 0 → division-by-zero guarded ─────────────────────
console.log('\n[5] netCost = 0 → unpaidRatioPct = 0, roiAccrual = 0 (no NaN)');
{
  const b = computeBudgetTerms({ totalAdsUsd: 0, totalPayUsd: 0, taxUsd: 0, feeUsd: 0 });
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

// ─── Case 6 · both commission & pay null → no crash, zero result ─────────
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

  // New: Pay independent (say, 400 out of 1150 obligation).
  const b = computeBudgetTerms({ totalAdsUsd: 1000, totalPayUsd: 400, taxUsd: 100, feeUsd: 50 });
  eq(b.netCostUsd, 1150, '  netCost = 1000 + 150');
  eq(b.unpaidUsd, 750, '  unpaid = 1150 − 400');
  close(b.unpaidRatioPct, 65.217_391_304_347_83, 1e-6, '  unpaidRatioPct ≈ 65.22%');
  // FIX-1 · alias is now DƯƠNG (was -750, now +750). Ensures ring/text UI
  // does not silently show 0% when there is real debt.
  eq(b.optimizedBudgetUsd, 750, '  legacy alias = +unpaid (FIX-1: DƯƠNG, ≠ 0)');
  close(b.budgetEfficiencyPct, 65.217_391_304_347_83, 1e-6, '  legacy pct alias = +unpaidRatioPct');
  if (b.optimizedBudgetUsd > 0) ok('  optimizedBudget DƯƠNG (BUG-2 gone + FIX-1 sign fix)');
  else bad('  optimizedBudget not positive — FIX-1 broken');
}

// ─── Case 7 (NEW) · FIX-2 danh mục hỗn hợp — không mất phí ───────────────
console.log('\n[7] FIX-2 · per-row tax/fee fallback: 20 mapped + 85 unmapped → tổng phí ≈ 1050');
{
  // 20 hàng đã tách VAT (tax:10 + fee:2.5 + feesTotal:12.5)
  // 85 hàng chưa tách   (tax:null + fee:null + feesTotal:9.411764)
  // Kỳ vọng: 20×12.5 + 85×9.411764 = 250 + 800 = 1050
  const rows = [];
  for (let i = 0; i < 20; i++) rows.push({ taxAmountUsd: 10, feeAmountUsd: 2.5, feesTotalUsd: 12.5 });
  for (let i = 0; i < 85; i++) rows.push({ taxAmountUsd: null, feeAmountUsd: null, feesTotalUsd: 9.411764 });
  const agg = aggregatePerRow(rows);

  eq(agg.taxUsd, 200, '  taxUsd (20×10) = 200');
  close(agg.feeUsd, 850, 1e-3, '  feeUsd = 20×2.5 + 85×9.411764 = 50 + 800 ≈ 850');
  const total = agg.taxUsd + agg.feeUsd;
  close(total, 1050, 1e-3, '  total tax+fee ≈ 1050 (KHÔNG phải 250)');

  // Sanity: buggy category-level formula (previous impl) would return 250.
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

// ─── Case 8 (NEW) · FIX-3 không triệt tiêu chéo ──────────────────────────
console.log('\n[8] FIX-3 · triệt tiêu chéo: {+5000, -5000} → unpaid = 5000 (KHÔNG phải 0)');
{
  const rows = [
    { balanceAmountUsd: 5000,  spendTotalUsd: 0, feesTotalUsd: 0, paymentsTotalUsd: 0 },
    { balanceAmountUsd: -5000, spendTotalUsd: 0, feesTotalUsd: 0, paymentsTotalUsd: 0 },
  ];
  const agg = aggregatePerRow(rows);
  eq(agg.unpaidUsd, 5000, '  Σ max(0, bal) = max(0,+5000) + max(0,-5000) = 5000');
  eq(agg.unpaidEstimatedRows, 0, '  không hàng nào NULL → 0 ước tính');

  // Sentinel: cấp-tổng sai
  const sumBal = rows.reduce((s, r) => s + num(r.balanceAmountUsd), 0);
  const wrongTotalLevel = Math.max(0, sumBal);
  eq(wrongTotalLevel, 0, '  (sentinel) max(0, Σ bal) = 0 — triệt tiêu chéo');
  if (agg.unpaidUsd - wrongTotalLevel === 5000) ok('  per-row max cô lập triệt tiêu chéo');
  else bad('  per-row aggregation gãy');
}

// ─── Case 9 (NEW) · FIX-3 hàng NULL rơi về ước tính, đếm cờ đúng ─────────
console.log('\n[9] FIX-3 · hàng NULL bal → ước tính max(0, spend+fees − pay); đếm cờ đúng');
{
  const rows = [
    // 2 hàng có bal → cộng trực tiếp
    { balanceAmountUsd: 100, spendTotalUsd: 999, feesTotalUsd: 999, paymentsTotalUsd: 999 },
    { balanceAmountUsd: -50, spendTotalUsd: 999, feesTotalUsd: 999, paymentsTotalUsd: 999 },
    // 3 hàng NULL bal → ước tính rowNet − pay
    { balanceAmountUsd: null, spendTotalUsd: 200, feesTotalUsd: 30, paymentsTotalUsd: 100 }, // → 130
    { balanceAmountUsd: null, spendTotalUsd: 50,  feesTotalUsd: 0,  paymentsTotalUsd: 200 }, // → max(0, -150) = 0
    { balanceAmountUsd: null, spendTotalUsd: 0,   feesTotalUsd: 0,  paymentsTotalUsd: 0 },   // → 0
  ];
  const agg = aggregatePerRow(rows);
  // bal-based: max(0,+100) + max(0,-50) = 100
  // estimated: 130 + 0 + 0 = 130
  eq(agg.unpaidUsd, 230, '  100 (from bal) + 130 (estimated) = 230');
  eq(agg.unpaidEstimatedRows, 3, '  đúng 3 hàng NULL đếm là ước tính');
}

// ─── Case 10 (NEW) · FIX-6 · mẫu số cùng hệ (stock ÷ stock) ──────────────
console.log('\n[10] FIX-6 · unpaidRatioPct = unpaid / (unpaid + totalPay), KHÔNG chia netCost');
{
  // (a) Ca thường (không carry-forward) — pct BẰNG ĐÚNG giá trị pre-FIX-6.
  //     unpaid = max(0, netCost − pay); unpaid + pay ≡ netCost ⇒ mẫu giống.
  const a = computeBudgetTerms({ totalAdsUsd: 1000, totalPayUsd: 400, taxUsd: 100, feeUsd: 50 });
  // netCost = 1150, unpaid = 750 (fallback path), denom_new = 750 + 400 = 1150 = netCost
  close(a.unpaidRatioPct, 65.217_391_304_347_83, 1e-6, '  (a) ca thường ≈ 65.22% (bằng giá trị cũ)');

  // (b) Kỳ im lặng, đang nợ 109,936 (CID 708 §4b bằng chứng 1).
  //     Cũ: safeDiv(109936, 0) = 0 → ring RỖNG. Mới: 109936/(109936+0) = 100%.
  const b = computeBudgetTerms({
    totalAdsUsd: 0, totalPayUsd: 0, taxUsd: 0, feeUsd: 0,
    unpaidUsdOverride: 109_936,
  });
  eq(b.unpaidUsd, 109_936, '  (b) unpaid từ override = 109,936');
  eq(b.netCostUsd, 0, '  (b) netCost kỳ im lặng = 0');
  close(b.unpaidRatioPct, 100, 1e-9, '  (b) pct = 100% (KHÔNG phải 0%)');

  // (c) Nợ luỹ kế 50,000, kỳ tiêu 1,000, chưa trả gì.
  //     Cũ: 50000/1000 = 5000% → clamp về 100. Mới: 50000/(50000+0) = 100%.
  const c = computeBudgetTerms({
    totalAdsUsd: 1000, totalPayUsd: 0, taxUsd: 0, feeUsd: 0,
    unpaidUsdOverride: 50_000,
  });
  eq(c.unpaidUsd, 50_000, '  (c) unpaid override = 50,000');
  eq(c.netCostUsd, 1000, '  (c) netCost = 1,000');
  close(c.unpaidRatioPct, 100, 1e-9, '  (c) pct = 100% (KHÔNG phải 5000% rồi clamp)');

  // (d) unpaid = 0, pay = 500 → pct = 0, không NaN.
  const d = computeBudgetTerms({
    totalAdsUsd: 0, totalPayUsd: 500, taxUsd: 0, feeUsd: 0,
    unpaidUsdOverride: 0,
  });
  eq(d.unpaidRatioPct, 0, '  (d) unpaid=0, pay=500 → pct = 0');
  eq(Number.isFinite(d.unpaidRatioPct), true, '  (d) finite (không NaN)');

  // (e) Cả hai 0 → pct = 0 qua safeDiv guard.
  const e = computeBudgetTerms({
    totalAdsUsd: 0, totalPayUsd: 0, taxUsd: 0, feeUsd: 0,
    unpaidUsdOverride: 0,
  });
  eq(e.unpaidRatioPct, 0, '  (e) 0/0 → 0 (safeDiv guard)');
  eq(Number.isFinite(e.unpaidRatioPct), true, '  (e) finite');
}

// ─── Report ──────────────────────────────────────────────────────────────
console.log(`\nResult: ${pass} passed, ${fail} failed.`);
if (fail > 0) process.exit(1);
