// billings-usd test — verify Wise-frozen USD compute logic.
// Node script, mock fetch (Wise) + inline copy of computeUsdFrozen algorithm
// (sync-upsert.ts is TypeScript, easier to test algorithm here directly).

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, okMsg, badMsg) { if (cond) ok(okMsg); else bad(badMsg || okMsg); }
function assertClose(actual, expected, epsilon, msg) {
  const diff = Math.abs(actual - expected);
  if (diff <= epsilon) ok(`${msg} (${actual} ≈ ${expected})`);
  else bad(`${msg} expected ${expected}, got ${actual}, diff ${diff}`);
}

// Mock Wise fetch — simulate rates similar to real 2026 KRW/UAH/VND → USD
const MOCK_RATES = {
  KRW: 0.00073,
  UAH: 0.024,
  VND: 0.000041,
};
let wiseCallCount = 0;
async function mockFetchWiseRate(source, target) {
  wiseCallCount++;
  if (target !== 'USD') return { error: 'test-only-usd-target' };
  const src = source.toUpperCase();
  if (src === 'USD') return { value: 1, cached: false };
  const v = MOCK_RATES[src];
  if (!v) return { error: 'no-mock-rate' };
  return { value: v, cached: false };
}

// Inline the compute logic (mirror sync-upsert.ts computeUsdFrozen)
async function computeUsdFrozen({ currency, extensionRate, native }) {
  let rate = null;
  let convRateAt = null;
  if (extensionRate != null && Number.isFinite(extensionRate) && extensionRate > 0) {
    rate = extensionRate;
    convRateAt = new Date();
  } else if (currency && currency.toUpperCase() === 'USD') {
    rate = 1;
    convRateAt = new Date();
  } else if (currency) {
    const r = await mockFetchWiseRate(currency, 'USD');
    if ('value' in r && r.value > 0) {
      rate = r.value;
      convRateAt = new Date();
    }
  }
  const spend = native.spendTotal, adj = native.adjustmentTotal, fees = native.feesTotal;
  const netCost = [spend, adj, fees].filter((x) => x != null).length > 0
    ? [spend, adj, fees].reduce((a, b) => (a || 0) + (b || 0), 0) : null;
  const mul = (v) => (v != null && rate != null) ? Number((v * rate).toFixed(6)) : null;
  return {
    convRateUsd: rate,
    convRateAt,
    spendTotalUsd: mul(spend),
    balanceAmountUsd: mul(native.balanceAmount),
    paymentsTotalUsd: mul(native.paymentsTotal),
    startingBalanceUsd: mul(native.startingBalance),
    feesTotalUsd: mul(fees),
    adjustmentTotalUsd: mul(adj),
    netCostUsd: mul(netCost),
  };
}

console.log('\n═══ billings-usd · Historical USD lock test ═══\n');

// ═════════════════════════════════════════════════════════════
console.log('Test 1 · CID 525-900-1264 (KRW, Jason\'s example)');
{
  const r = await computeUsdFrozen({
    currency: 'KRW',
    extensionRate: null,
    native: {
      spendTotal: 106870,      // "Total Ads" per Jason
      balanceAmount: 111544,   // "Balance" per Jason
      paymentsTotal: 15000,    // "Total Pay" per Jason
      startingBalance: 116544, // Hypothetical
      feesTotal: 19000,        // Hypothetical (to make netCost ≈ 126544)
      adjustmentTotal: 674,
    },
  });
  assert(r.convRateUsd === 0.00073, `convRateUsd = 0.00073 (KRW rate)`, `rate=${r.convRateUsd}`);
  assert(r.convRateAt instanceof Date, `convRateAt is Date (frozen timestamp)`, `type=${typeof r.convRateAt}`);
  assertClose(r.spendTotalUsd, 106870 * 0.00073, 0.001, 'spendTotalUsd = spend × rate');
  assertClose(r.balanceAmountUsd, 111544 * 0.00073, 0.001, 'balanceAmountUsd = balance × rate');
  assertClose(r.paymentsTotalUsd, 15000 * 0.00073, 0.001, 'paymentsTotalUsd = payments × rate');
  assertClose(r.netCostUsd, 126544 * 0.00073, 0.001, 'netCostUsd = (spend + adj + fees) × rate');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 2 · USD account (rate = 1, no Wise fetch)');
{
  wiseCallCount = 0;
  const r = await computeUsdFrozen({
    currency: 'USD',
    extensionRate: null,
    native: { spendTotal: 500, balanceAmount: 1000, paymentsTotal: 500, startingBalance: 1500, feesTotal: 50, adjustmentTotal: 0 },
  });
  assert(r.convRateUsd === 1,          'rate=1 for USD',        `rate=${r.convRateUsd}`);
  assert(wiseCallCount === 0,          'no Wise fetch for USD', `wiseCalls=${wiseCallCount}`);
  assert(r.spendTotalUsd === 500,      'spendTotalUsd = 500',   `${r.spendTotalUsd}`);
  assert(r.netCostUsd === 550,         'netCostUsd = 550',      `${r.netCostUsd}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 3 · UAH account (Wise fetch)');
{
  wiseCallCount = 0;
  const r = await computeUsdFrozen({
    currency: 'UAH',
    extensionRate: null,
    native: { spendTotal: 10000, balanceAmount: 5000, paymentsTotal: 12000, startingBalance: 3000, feesTotal: 1000, adjustmentTotal: 0 },
  });
  assert(r.convRateUsd === 0.024,      'rate = 0.024 (UAH)',           `rate=${r.convRateUsd}`);
  assert(wiseCallCount === 1,          'Wise fetched once',            `calls=${wiseCallCount}`);
  assertClose(r.spendTotalUsd, 240, 0.001, 'spendTotalUsd = 10000 × 0.024');
  assertClose(r.netCostUsd, 264, 0.001,    'netCostUsd = 11000 × 0.024');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 4 · VND account');
{
  const r = await computeUsdFrozen({
    currency: 'VND',
    extensionRate: null,
    native: { spendTotal: 5000000, balanceAmount: 1000000, paymentsTotal: 4000000, startingBalance: 0, feesTotal: 500000, adjustmentTotal: 0 },
  });
  assert(r.convRateUsd === 0.000041,   'rate = 0.000041 (VND)',        `rate=${r.convRateUsd}`);
  assertClose(r.spendTotalUsd, 205, 0.01,  'VND spend 5M → 205 USD');
  assertClose(r.paymentsTotalUsd, 164, 0.01, 'VND pay 4M → 164 USD');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 5 · Extension provided rate (backward compat priority)');
{
  wiseCallCount = 0;
  const r = await computeUsdFrozen({
    currency: 'KRW',
    extensionRate: 0.00080,  // Different from mock KRW rate (0.00073) — should be USED
    native: { spendTotal: 100000, balanceAmount: 0, paymentsTotal: 0, startingBalance: 0, feesTotal: 0, adjustmentTotal: 0 },
  });
  assert(r.convRateUsd === 0.00080,    'extensionRate has priority',    `rate=${r.convRateUsd}`);
  assert(wiseCallCount === 0,          'no Wise fetch when ext provides', `calls=${wiseCallCount}`);
  assert(r.spendTotalUsd === 80,       'spendTotalUsd uses ext rate',   `${r.spendTotalUsd}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 6 · Wise fail → USD null, native preserved (graceful degradation)');
{
  const r = await computeUsdFrozen({
    currency: 'XYZ',  // unknown currency, mock returns error
    extensionRate: null,
    native: { spendTotal: 500, balanceAmount: 200, paymentsTotal: 300, startingBalance: 400, feesTotal: 50, adjustmentTotal: 0 },
  });
  assert(r.convRateUsd === null,       'rate=null when Wise fails',    `rate=${r.convRateUsd}`);
  assert(r.convRateAt === null,        'convRateAt=null when no rate', `at=${r.convRateAt}`);
  assert(r.spendTotalUsd === null,     'spendTotalUsd null',           `${r.spendTotalUsd}`);
  assert(r.balanceAmountUsd === null,  'balanceAmountUsd null',        `${r.balanceAmountUsd}`);
  assert(r.netCostUsd === null,        'netCostUsd null',              `${r.netCostUsd}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 7 · Zero amounts (valid, not null)');
{
  const r = await computeUsdFrozen({
    currency: 'KRW',
    extensionRate: null,
    native: { spendTotal: 0, balanceAmount: 0, paymentsTotal: 0, startingBalance: 0, feesTotal: 0, adjustmentTotal: 0 },
  });
  assert(r.spendTotalUsd === 0,        'zero × rate = 0 (not null)',   `${r.spendTotalUsd}`);
  assert(r.netCostUsd === 0,           'netCost zero',                  `${r.netCostUsd}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 8 · Null native → USD null (not 0)');
{
  const r = await computeUsdFrozen({
    currency: 'KRW',
    extensionRate: null,
    native: { spendTotal: null, balanceAmount: null, paymentsTotal: null, startingBalance: null, feesTotal: null, adjustmentTotal: null },
  });
  assert(r.spendTotalUsd === null,     'null spend → null USD',   `${r.spendTotalUsd}`);
  assert(r.netCostUsd === null,        'null netCost (all null)', `${r.netCostUsd}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 9 · No currency → USD null (defensive)');
{
  const r = await computeUsdFrozen({
    currency: null,
    extensionRate: null,
    native: { spendTotal: 100, balanceAmount: 0, paymentsTotal: 0, startingBalance: 0, feesTotal: 0, adjustmentTotal: 0 },
  });
  assert(r.convRateUsd === null,       'rate=null when currency missing', `${r.convRateUsd}`);
  assert(r.spendTotalUsd === null,     'no USD compute possible',         `${r.spendTotalUsd}`);
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ${pass} pass, ${fail} fail\n`);
