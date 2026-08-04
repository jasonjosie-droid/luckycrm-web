// Dashboard v1 Phase A · compute-metrics formulas test.
// Mirrors src/lib/dashboard/compute-metrics.ts algorithm inline.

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

// ─── Inline mirror ──────────────────────────────────────────────────────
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

function computeBudgetTerms(input) {
  const totalAdsUsd = num(input.totalAdsUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const taxFeeUsd = num(input.taxUsd) + num(input.feeUsd);
  const optimizedBudgetUsd = totalAdsUsd - totalPayUsd - taxFeeUsd;
  const budgetEfficiencyPct = 100 * safeDiv(optimizedBudgetUsd, totalAdsUsd);
  return { totalAdsUsd, totalPayUsd, taxFeeUsd, optimizedBudgetUsd, budgetEfficiencyPct };
}

// Mirror of computeRoiTerms per PLAN §0.5 F2 (Phase B hotfix 2026-08-04).
function computeRoiTerms(input) {
  const commissionUsd = num(input.commissionUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const gatewayFeeUsd = num(input.gatewayFeeUsd);
  const opCostUsd = num(input.opCostUsd);
  const roi1Campaign = safeDiv(commissionUsd, totalPayUsd);
  const roi2CashOut = safeDiv(commissionUsd - gatewayFeeUsd, totalPayUsd);
  const netProfitUsd = commissionUsd - totalPayUsd - gatewayFeeUsd - opCostUsd;
  const roi3Denom = totalPayUsd + opCostUsd;
  const roi3Business = safeDiv(netProfitUsd, roi3Denom);
  const marginPct = 100 * safeDiv(netProfitUsd, roi3Denom);
  return { roi1Campaign, roi2CashOut, roi3Business, netProfitUsd, marginPct };
}

function normalizeGateway(raw) {
  if (!raw) return 'UNKNOWN';
  const up = String(raw).toUpperCase().trim();
  if (up === 'PAYPAL' || up === 'WISE' || up === 'PAYONEER' || up === 'CRYPTO') return up;
  return 'UNKNOWN';
}

function aggregateByGateway(rows) {
  const buckets = {
    PAYPAL:   { grossUsd: 0, feeUsd: 0, count: 0 },
    WISE:     { grossUsd: 0, feeUsd: 0, count: 0 },
    PAYONEER: { grossUsd: 0, feeUsd: 0, count: 0 },
    CRYPTO:   { grossUsd: 0, feeUsd: 0, count: 0 },
    UNKNOWN:  { grossUsd: 0, feeUsd: 0, count: 0 },
  };
  for (const r of rows) {
    const b = normalizeGateway(r.gatewayType);
    buckets[b].grossUsd += num(r.grossUsd);
    buckets[b].feeUsd += num(r.feeUsd);
    buckets[b].count += 1;
  }
  const totalGross = Object.values(buckets).reduce((s, b) => s + b.grossUsd, 0);
  const order = ['PAYPAL', 'WISE', 'PAYONEER', 'CRYPTO', 'UNKNOWN'];
  return order.map((g) => {
    const b = buckets[g];
    return {
      gateway: g,
      grossUsd: b.grossUsd,
      feeUsd: b.feeUsd,
      netUsd: b.grossUsd - b.feeUsd,
      count: b.count,
      sharePct: 100 * safeDiv(b.grossUsd, totalGross),
    };
  });
}

// ─── Tests ──────────────────────────────────────────────────────────────

console.log('\n▶ 1. computeBudgetTerms · 4-term breakdown');
{
  const r = computeBudgetTerms({ totalAdsUsd: 1000, totalPayUsd: 800, taxUsd: 50, feeUsd: 30 });
  eq(r.totalAdsUsd, 1000, 'totalAds passthrough');
  eq(r.totalPayUsd, 800, 'totalPay passthrough');
  eq(r.taxFeeUsd, 80, 'tax + fee sum');
  eq(r.optimizedBudgetUsd, 120, 'optimized = 1000 - 800 - 80');
  close(r.budgetEfficiencyPct, 12, 0.001, 'efficiency 12%');
}

console.log('\n▶ 2. computeBudgetTerms · zero totalAds → 0 efficiency');
{
  const r = computeBudgetTerms({ totalAdsUsd: 0, totalPayUsd: 0, taxUsd: 0, feeUsd: 0 });
  eq(r.optimizedBudgetUsd, 0, 'all zero');
  eq(r.budgetEfficiencyPct, 0, 'no div-by-zero');
}

console.log('\n▶ 3. computeBudgetTerms · negative optimized (overspend)');
{
  const r = computeBudgetTerms({ totalAdsUsd: 500, totalPayUsd: 600, taxUsd: 20, feeUsd: 10 });
  eq(r.optimizedBudgetUsd, -130, 'overspend surfaces as negative');
  close(r.budgetEfficiencyPct, -26, 0.001, 'negative efficiency');
}

console.log('\n▶ 4. computeBudgetTerms · null/undefined coerce → 0');
{
  const r = computeBudgetTerms({ totalAdsUsd: null, totalPayUsd: undefined, taxUsd: 'not-a-number', feeUsd: 0 });
  eq(r.totalAdsUsd, 0, 'null → 0');
  eq(r.totalPayUsd, 0, 'undefined → 0');
  eq(r.taxFeeUsd, 0, 'NaN string → 0');
}

console.log('\n▶ 5. computeBudgetTerms · Decimal-like objects coerce via Number()');
{
  const decLike = { valueOf: () => 500 };
  const r = computeBudgetTerms({ totalAdsUsd: decLike, totalPayUsd: 400, taxUsd: 10, feeUsd: 10 });
  eq(r.totalAdsUsd, 500, 'Prisma Decimal-like coerce');
  eq(r.optimizedBudgetUsd, 80, 'still computes correctly');
}

console.log('\n▶ 6. computeRoiTerms · profitable case (PLAN §0.5 F2)');
{
  // PLAN §0.5 F2 verbatim compute:
  //   commission=500, totalPay=200, gatewayFee=30, opCost=50
  //   ROI-1 = 500/200 = 2.5
  //   ROI-2 = (500-30)/200 = 470/200 = 2.35
  //   netProfit = 500 - 200 - 30 - 50 = 220
  //   ROI-3 = 220/(200+50) = 220/250 = 0.88
  //   margin% = 100 * 220/250 = 88
  const r = computeRoiTerms({
    commissionUsd: 500, totalPayUsd: 200, gatewayFeeUsd: 30, opCostUsd: 50,
  });
  close(r.roi1Campaign, 2.5,   0.001, 'ROI-1 = 500/200');
  close(r.roi2CashOut,  2.35,  0.001, 'ROI-2 = (500-30)/200');
  eq(r.netProfitUsd, 220, 'net = 500-200-30-50');
  close(r.roi3Business, 0.88, 0.001, 'ROI-3 = 220/(200+50)');
  close(r.marginPct, 88, 0.001, 'margin = 100*220/250');
}

console.log('\n▶ 7. computeRoiTerms · loss case (netProfit negative)');
{
  // PLAN §0.5 F2 verbatim compute:
  //   commission=100, totalPay=300, gatewayFee=20, opCost=50
  //   netProfit = 100 - 300 - 20 - 50 = -270
  //   ROI-1 = 100/300 = 0.333333
  //   ROI-2 = (100-20)/300 = 80/300 = 0.266667
  //   ROI-3 = -270/(300+50) = -270/350 = -0.771428
  //   margin% = 100 * -270/350 = -77.142857
  const r = computeRoiTerms({
    commissionUsd: 100, totalPayUsd: 300, gatewayFeeUsd: 20, opCostUsd: 50,
  });
  close(r.roi1Campaign, 0.333333, 0.001, 'ROI-1 = 100/300');
  close(r.roi2CashOut,  0.266667, 0.001, 'ROI-2 = (100-20)/300');
  eq(r.netProfitUsd, -270, 'net = -270');
  close(r.roi3Business, -0.771428, 0.001, 'ROI-3 = -270/350');
  close(r.marginPct, -77.142857, 0.001, 'margin = 100*-270/350');
}

console.log('\n▶ 8. computeRoiTerms · zero denominators (never crash)');
{
  // PLAN §0.5 F2 verbatim compute:
  //   commission=100, totalPay=0, gatewayFee=0, opCost=0
  //   ROI-1 = 100/0 → safeDiv → 0
  //   ROI-2 = (100-0)/0 → safeDiv → 0
  //   netProfit = 100 - 0 - 0 - 0 = 100
  //   ROI-3 = 100/(0+0) → safeDiv → 0
  //   margin% = 100 * 100/0 → safeDiv → 0
  const r = computeRoiTerms({
    commissionUsd: 100, totalPayUsd: 0, gatewayFeeUsd: 0, opCostUsd: 0,
  });
  eq(r.roi1Campaign, 0, 'ROI-1 zero pay');
  eq(r.roi2CashOut, 0, 'ROI-2 zero pay');
  eq(r.roi3Business, 0, 'ROI-3 zero denom');
  eq(r.marginPct, 0, 'margin zero div');
  eq(r.netProfitUsd, 100, 'net still valid');
}

console.log('\n▶ 9. computeRoiTerms · everything zero');
{
  const r = computeRoiTerms({
    commissionUsd: 0, totalPayUsd: 0, gatewayFeeUsd: 0, opCostUsd: 0,
  });
  eq(r.roi1Campaign, 0, 'all zero → ROI-1');
  eq(r.roi2CashOut, 0, 'all zero → ROI-2');
  eq(r.roi3Business, 0, 'all zero → ROI-3');
  eq(r.netProfitUsd, 0, 'all zero → net');
  eq(r.marginPct, 0, 'all zero → margin');
}

console.log('\n▶ 9b. computeRoiTerms · gatewayFee reduces cash-out ROI (PLAN §0.5 F2 semantics)');
{
  // PLAN §0.5 F2: ROI-2 uses (commission − gatewayFee), so raising the fee
  // must drop ROI-2 while ROI-1 stays untouched. Guard against a regression
  // that reintroduces Phase A's `commission / totalAds` behavior.
  const withoutFee = computeRoiTerms({ commissionUsd: 1000, totalPayUsd: 500, gatewayFeeUsd: 0,   opCostUsd: 0 });
  const withFee    = computeRoiTerms({ commissionUsd: 1000, totalPayUsd: 500, gatewayFeeUsd: 100, opCostUsd: 0 });
  eq(withoutFee.roi1Campaign, withFee.roi1Campaign, 'ROI-1 unaffected by gatewayFee');
  close(withoutFee.roi2CashOut, 2.0, 0.001, 'ROI-2 no fee = 1000/500');
  close(withFee.roi2CashOut,    1.8, 0.001, 'ROI-2 fee=100 → (1000-100)/500 = 1.8');
  eq(withFee.netProfitUsd, 400, 'gatewayFee subtracts from netProfit');
}

console.log('\n▶ 10. aggregateByGateway · empty → 5 zero buckets');
{
  const r = aggregateByGateway([]);
  eq(r.length, 5, '5 buckets even empty');
  const gws = r.map((x) => x.gateway).join(',');
  eq(gws, 'PAYPAL,WISE,PAYONEER,CRYPTO,UNKNOWN', 'order fixed');
  eq(r[0].grossUsd, 0, 'zero fill');
  eq(r[0].sharePct, 0, 'zero share');
}

console.log('\n▶ 11. aggregateByGateway · full 4 gateway + UNKNOWN');
{
  const r = aggregateByGateway([
    { grossUsd: 100, feeUsd: 3, gatewayType: 'PAYPAL' },
    { grossUsd: 200, feeUsd: 4, gatewayType: 'WISE' },
    { grossUsd: 300, feeUsd: 2, gatewayType: 'PAYONEER' },
    { grossUsd: 400, feeUsd: 20, gatewayType: 'CRYPTO' },
    { grossUsd: 50, feeUsd: 0, gatewayType: null },
    { grossUsd: 30, feeUsd: 0, gatewayType: 'UNKNOWN' },
  ]);
  // Total gross = 1080
  eq(r[0].grossUsd, 100, 'PAYPAL');
  eq(r[1].grossUsd, 200, 'WISE');
  eq(r[2].grossUsd, 300, 'PAYONEER');
  eq(r[3].grossUsd, 400, 'CRYPTO');
  eq(r[4].grossUsd, 80, 'UNKNOWN = null + explicit UNKNOWN');
  eq(r[4].count, 2, 'UNKNOWN count = 2');
  close(r[0].sharePct, 9.259, 0.01, 'PAYPAL share ~9.26%');
  close(r[3].sharePct, 37.037, 0.01, 'CRYPTO share ~37%');
  const totalShare = r.reduce((s, x) => s + x.sharePct, 0);
  close(totalShare, 100, 0.01, 'shares sum to 100');
}

console.log('\n▶ 12. aggregateByGateway · net = gross − fee');
{
  const r = aggregateByGateway([
    { grossUsd: 100, feeUsd: 4, gatewayType: 'PAYPAL' },
  ]);
  eq(r[0].netUsd, 96, 'net PAYPAL = 100 - 4');
}

console.log('\n▶ 13. aggregateByGateway · case-insensitive gatewayType');
{
  const r = aggregateByGateway([
    { grossUsd: 50, feeUsd: 0, gatewayType: 'paypal' },
    { grossUsd: 50, feeUsd: 0, gatewayType: 'PayPal' },
    { grossUsd: 50, feeUsd: 0, gatewayType: '  WISE  ' },
  ]);
  eq(r[0].count, 2, 'lowercase + mixed case → PAYPAL bucket');
  eq(r[1].count, 1, 'trimmed WISE bucket');
  eq(r[0].grossUsd, 100, 'PAYPAL sum');
}

console.log('\n▶ 14. aggregateByGateway · unrecognized gateway → UNKNOWN');
{
  const r = aggregateByGateway([
    { grossUsd: 100, feeUsd: 0, gatewayType: 'STRIPE' },
    { grossUsd: 200, feeUsd: 0, gatewayType: 'BANK' },
  ]);
  eq(r[4].count, 2, 'both unknown gateways bucket to UNKNOWN');
  eq(r[4].grossUsd, 300, 'UNKNOWN sum');
}

console.log('\n▶ 15. num() defensive coerce');
eq(num(null), 0, 'null');
eq(num(undefined), 0, 'undefined');
eq(num(NaN), 0, 'NaN');
eq(num(Infinity), 0, 'Infinity');
eq(num('abc'), 0, 'non-numeric string');
eq(num('42'), 42, 'numeric string');
eq(num({ valueOf: () => 3.14 }), 3.14, 'Decimal-like');

// ─── Summary ────────────────────────────────────────────────────────────
console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
