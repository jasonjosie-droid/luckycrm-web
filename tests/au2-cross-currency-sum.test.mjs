// AU2 · Cross-currency aggregate SUM correctness test.
// Verify: dashboard totals, KPI totals, top-spenders ranking all use USD for cross-currency,
// keep native for single-currency, expose per-currency breakdown.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, okMsg, badMsg) { if (cond) ok(okMsg); else bad(badMsg || okMsg); }
function assertClose(actual, expected, epsilon, msg) {
  const diff = Math.abs(actual - expected);
  if (diff <= epsilon) ok(`${msg} (${actual} ≈ ${expected})`);
  else bad(`${msg} expected ${expected}, got ${actual}, diff ${diff}`);
}

// Mirror num() helper (Decimal|null|undefined → number)
function num(v) {
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// ═════════════════════════════════════════════════════════════
// Mirror /api/dashboard/overview aggregate algorithm
function computeOverviewTotals(accounts) {
  const totalActualCost = accounts.reduce((s, a) => s + num(a.totalSpendAmount), 0);
  let totalActualCostUsd = 0;
  let usdCoverageWith = 0;
  for (const a of accounts) {
    if (a.spendTotalUsd != null) {
      totalActualCostUsd += num(a.spendTotalUsd);
      usdCoverageWith++;
    }
  }
  const totalActualCostByCurrency = {};
  for (const a of accounts) {
    const cur = a.currency || 'UNKNOWN';
    totalActualCostByCurrency[cur] = (totalActualCostByCurrency[cur] || 0) + num(a.totalSpendAmount);
  }
  return {
    totalActualCost, totalActualCostUsd, totalActualCostByCurrency,
    usdCoverage: { total: accounts.length, withUsd: usdCoverageWith },
  };
}

// ═════════════════════════════════════════════════════════════
// Mirror /lib/kpi.ts per-employee algorithm
function computeKpiSpend(accounts) {
  const totalSpend = accounts.reduce((s, a) => s + num(a.totalSpendAmount), 0);
  let totalSpendUsd = 0;
  let usdWith = 0;
  const cur = new Set();
  for (const a of accounts) {
    if (a.currency) cur.add(a.currency);
    if (a.spendTotalUsd != null) {
      totalSpendUsd += num(a.spendTotalUsd);
      usdWith++;
    }
  }
  return {
    totalSpend, totalSpendUsd,
    spendCurrencies: [...cur], isMixedCurrency: cur.size > 1,
    usdCoverage: { total: accounts.length, withUsd: usdWith },
  };
}

// ═════════════════════════════════════════════════════════════
// Mirror /lib/reports.ts topSpenders algorithm
function topSpenders(accounts, take = 5) {
  const nn = (v) => (v == null ? 0 : Number(v));
  return [...accounts]
    .filter((a) => nn(a.totalSpendAmount) > 0 || nn(a.spendTotalUsd) > 0)
    .sort((a, b) => nn(b.spendTotalUsd) - nn(a.spendTotalUsd))
    .slice(0, take)
    .map((a) => ({
      cid: a.cid, name: a.accountName, cost: nn(a.totalSpendAmount),
      currency: a.currency,
      costUsd: a.spendTotalUsd != null ? nn(a.spendTotalUsd) : null,
    }));
}

console.log('\n═══ AU2 · Cross-currency aggregate SUM correctness ═══\n');

// ═════════════════════════════════════════════════════════════
console.log('Test 1 · Dashboard overview — mixed currency (Jason\'s real case)');
{
  const accounts = [
    { currency: 'KRW', totalSpendAmount: 106870, spendTotalUsd: 78.01 },   // Jason CID 525-900-1264
    { currency: 'UAH', totalSpendAmount: 10000,  spendTotalUsd: 240 },     // UAH sample
    { currency: 'USD', totalSpendAmount: 500,    spendTotalUsd: 500 },     // USD sample
    { currency: 'VND', totalSpendAmount: 5000000, spendTotalUsd: 205 },    // VND sample
  ];
  const t = computeOverviewTotals(accounts);
  // Native sum meaningless (106870 + 10000 + 500 + 5000000 = 5117370)
  assert(t.totalActualCost === 5117370, 'native sum computed (misleading, mixed currency)', `got ${t.totalActualCost}`);
  // USD sum meaningful (78.01 + 240 + 500 + 205 = 1023.01)
  assertClose(t.totalActualCostUsd, 1023.01, 0.01, 'USD sum cross-currency safe');
  assert(t.usdCoverage.withUsd === 4, 'all 4 accounts have USD', `got ${t.usdCoverage.withUsd}`);
  assert(t.usdCoverage.total === 4, 'total = 4', `got ${t.usdCoverage.total}`);
  assert(t.totalActualCostByCurrency.KRW === 106870, 'KRW bucket = 106870');
  assert(t.totalActualCostByCurrency.UAH === 10000,  'UAH bucket = 10000');
  assert(t.totalActualCostByCurrency.USD === 500,    'USD bucket = 500');
  assert(t.totalActualCostByCurrency.VND === 5000000, 'VND bucket = 5M');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 2 · Dashboard overview — Wise partial failure (VND missing USD)');
{
  const accounts = [
    { currency: 'KRW', totalSpendAmount: 106870, spendTotalUsd: 78.01 },
    { currency: 'USD', totalSpendAmount: 500,    spendTotalUsd: 500 },
    { currency: 'VND', totalSpendAmount: 5000000, spendTotalUsd: null }, // Wise fail
  ];
  const t = computeOverviewTotals(accounts);
  assertClose(t.totalActualCostUsd, 578.01, 0.01, 'USD sum excludes null (partial)');
  assert(t.usdCoverage.withUsd === 2, 'only 2/3 have USD', `got ${t.usdCoverage.withUsd}`);
  assert(t.usdCoverage.total === 3, 'total = 3');
  // Per-currency preserved regardless
  assert(t.totalActualCostByCurrency.VND === 5000000, 'VND bucket preserved (native)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 3 · Dashboard overview — single currency (backward compat)');
{
  const accounts = [
    { currency: 'USD', totalSpendAmount: 500,  spendTotalUsd: 500 },
    { currency: 'USD', totalSpendAmount: 1000, spendTotalUsd: 1000 },
    { currency: 'USD', totalSpendAmount: 200,  spendTotalUsd: 200 },
  ];
  const t = computeOverviewTotals(accounts);
  assert(t.totalActualCost === 1700,    'native sum correct for single-currency (USD)');
  assert(t.totalActualCostUsd === 1700, 'USD sum matches native (USD=1)');
  assert(Object.keys(t.totalActualCostByCurrency).length === 1, 'one currency bucket');
  assert(t.totalActualCostByCurrency.USD === 1700, 'USD bucket = 1700');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 4 · KPI mixed currency detection');
{
  const accounts = [
    { currency: 'KRW', totalSpendAmount: 106870, spendTotalUsd: 78.01 },
    { currency: 'UAH', totalSpendAmount: 10000,  spendTotalUsd: 240 },
  ];
  const k = computeKpiSpend(accounts);
  assert(k.isMixedCurrency === true, 'isMixedCurrency=true for 2 currencies');
  assert(k.spendCurrencies.length === 2, '2 currencies covered');
  assert(k.spendCurrencies.includes('KRW') && k.spendCurrencies.includes('UAH'), 'KRW+UAH detected');
  assertClose(k.totalSpendUsd, 318.01, 0.01, 'USD sum accurate');
  assert(k.usdCoverage.withUsd === 2, 'both accounts have USD');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 5 · KPI single currency — isMixedCurrency=false');
{
  const accounts = [
    { currency: 'USD', totalSpendAmount: 500, spendTotalUsd: 500 },
    { currency: 'USD', totalSpendAmount: 800, spendTotalUsd: 800 },
  ];
  const k = computeKpiSpend(accounts);
  assert(k.isMixedCurrency === false, 'isMixedCurrency=false for single currency');
  assert(k.spendCurrencies.length === 1, '1 currency');
  assert(k.totalSpend === 1300, 'native sum correct');
  assert(k.totalSpendUsd === 1300, 'USD sum matches native');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 6 · KPI zero accounts — safe defaults');
{
  const k = computeKpiSpend([]);
  assert(k.totalSpend === 0, 'totalSpend=0');
  assert(k.totalSpendUsd === 0, 'totalSpendUsd=0');
  assert(k.spendCurrencies.length === 0, 'no currencies');
  assert(k.isMixedCurrency === false, 'not mixed when empty');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 7 · Top spenders sort — KRW 106870 should NOT beat USD 500 in ranking');
{
  // Native ranking (WRONG — would put KRW 106870 first because number > 500)
  // USD ranking (CORRECT — USD 500 > KRW 78.01 USD)
  const accounts = [
    { cid: '525-900-1264', accountName: 'KRW small', currency: 'KRW', totalSpendAmount: 106870, spendTotalUsd: 78.01 },
    { cid: '111-111-1111', accountName: 'USD medium', currency: 'USD', totalSpendAmount: 500,   spendTotalUsd: 500 },
    { cid: '222-222-2222', accountName: 'VND big',    currency: 'VND', totalSpendAmount: 5000000, spendTotalUsd: 205 },
    { cid: '333-333-3333', accountName: 'UAH tiny',   currency: 'UAH', totalSpendAmount: 10000,   spendTotalUsd: 240 },
  ];
  const top = topSpenders(accounts);
  assert(top.length === 4, '4 spenders returned');
  // Correct USD ranking: USD 500 > UAH 240 > VND 205 > KRW 78.01
  assert(top[0].cid === '111-111-1111', `#1 = USD 500 (got ${top[0].cid})`);
  assert(top[1].cid === '333-333-3333', `#2 = UAH 240 (got ${top[1].cid})`);
  assert(top[2].cid === '222-222-2222', `#3 = VND 205 (got ${top[2].cid})`);
  assert(top[3].cid === '525-900-1264', `#4 = KRW 78.01 (got ${top[3].cid})`);
  // costUsd exposed for renderer
  assert(top[0].costUsd === 500,   'costUsd for USD account');
  assert(top[3].costUsd === 78.01, 'costUsd for KRW account');
  // Native cost preserved
  assert(top[3].cost === 106870,   'native cost preserved (KRW 106870)');
  assert(top[3].currency === 'KRW', 'currency label preserved');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 8 · Top spenders — accounts without USD ranked last (0 sort key) but still eligible');
{
  const accounts = [
    { cid: 'A', accountName: 'A', currency: 'USD', totalSpendAmount: 100,  spendTotalUsd: 100 },
    { cid: 'B', accountName: 'B', currency: 'VND', totalSpendAmount: 999999, spendTotalUsd: null }, // Wise fail
    { cid: 'C', accountName: 'C', currency: 'USD', totalSpendAmount: 50,   spendTotalUsd: 50 },
  ];
  const top = topSpenders(accounts);
  assert(top.length === 3, '3 spenders (B included though Wise fail)');
  assert(top[0].cid === 'A', '#1 = A (USD 100)');
  assert(top[1].cid === 'C', '#2 = C (USD 50)');
  assert(top[2].cid === 'B', '#3 = B (Wise fail → 0 sort key, ranked last)');
  assert(top[2].costUsd === null, 'B costUsd = null');
  assert(top[2].cost === 999999,  'B native cost preserved');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 9 · Top spenders — filter excludes accounts with 0 spend AND 0 USD');
{
  const accounts = [
    { cid: 'A', accountName: 'A', currency: 'USD', totalSpendAmount: 100, spendTotalUsd: 100 },
    { cid: 'B', accountName: 'B', currency: 'USD', totalSpendAmount: 0,   spendTotalUsd: 0 },   // filtered
    { cid: 'C', accountName: 'C', currency: 'USD', totalSpendAmount: null, spendTotalUsd: null }, // filtered
  ];
  const top = topSpenders(accounts);
  assert(top.length === 1, `only 1 spender (A), got ${top.length}`);
  assert(top[0].cid === 'A', '#1 = A');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 10 · Decimal string coercion (Prisma returns Decimal as object with valueOf)');
{
  // Simulate Prisma Decimal-like values (string that Number() can parse)
  const accounts = [
    { currency: 'KRW', totalSpendAmount: '106870',   spendTotalUsd: '78.01' },
    { currency: 'USD', totalSpendAmount: '500.5',    spendTotalUsd: '500.5' },
  ];
  const t = computeOverviewTotals(accounts);
  assertClose(t.totalActualCost, 107370.5, 0.01, 'string decimals parsed via num()');
  assertClose(t.totalActualCostUsd, 578.51, 0.01, 'USD string decimals parsed');
  assert(t.usdCoverage.withUsd === 2, 'both counted despite string type');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 11 · KPI goal SPEND uses USD (mixed currency accountability)');
{
  // Goal: 1000 USD SPEND
  // Native mixed = meaningless. USD sum = comparable.
  const accounts = [
    { currency: 'KRW', totalSpendAmount: 106870, spendTotalUsd: 78.01 },  // 78 USD
    { currency: 'USD', totalSpendAmount: 500,    spendTotalUsd: 500 },    // 500 USD
    { currency: 'UAH', totalSpendAmount: 10000,  spendTotalUsd: 240 },    // 240 USD
  ];
  const k = computeKpiSpend(accounts);
  // Total USD ≈ 818, goal 1000 → pct ≈ 82%
  const goal = { type: 'SPEND', targetValue: 1000 };
  const achieved = k.totalSpendUsd; // per new SPEND logic
  const pct = goal.targetValue > 0 ? Math.min(200, (achieved / goal.targetValue) * 100) : 0;
  assertClose(achieved, 818.01, 0.01, 'goal SPEND achieved uses totalSpendUsd');
  assertClose(pct, 81.801, 0.1, 'goal SPEND pct = achieved/target × 100');
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ${pass} pass, ${fail} fail\n`);
