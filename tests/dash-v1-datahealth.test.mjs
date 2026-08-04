// Dashboard v1 · DataHealth addendum (DR6 · 2026-08-04)
// Pure algorithm mirror of isCommissionNonUsd / isExpenseNonUsd predicates
// in src/lib/dashboard/fetch-data.ts. UI uses these counts to render an
// empty-state chip when USD aggregate = 0 but non-USD rows exist.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(msg);
  else bad(`${msg} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// Mirrors — must stay in sync with fetch-data.ts helpers.
function isCommissionNonUsd(r) {
  return (r.currency || '').toUpperCase() !== 'USD' && r.gatewayFeeUsd == null;
}
function isExpenseNonUsd(r) {
  return r.amountUsd == null && (r.currency || '').toUpperCase() !== 'USD';
}
function computeDataHealth({ commission, expense }) {
  return {
    commissionEntriesTotal: commission.length,
    commissionEntriesNonUsd: commission.filter(isCommissionNonUsd).length,
    expenseEntriesTotal: expense.length,
    expenseEntriesNonUsd: expense.filter(isExpenseNonUsd).length,
  };
}

console.log('\n▶ 1. Commission non-USD predicate');
{
  eq(isCommissionNonUsd({ currency: 'USD',  gatewayFeeUsd: null }), false, 'USD row → false (contributes)');
  eq(isCommissionNonUsd({ currency: 'USD',  gatewayFeeUsd: 1.2 }),  false, 'USD + fee → false');
  eq(isCommissionNonUsd({ currency: 'usd',  gatewayFeeUsd: null }), false, 'lowercase usd → false');
  eq(isCommissionNonUsd({ currency: 'VND',  gatewayFeeUsd: null }), true,  'VND w/o fee-usd → true');
  eq(isCommissionNonUsd({ currency: 'VND',  gatewayFeeUsd: 0.5 }),  false, 'VND WITH gatewayFeeUsd → false (has USD counterpart)');
  eq(isCommissionNonUsd({ currency: 'EUR',  gatewayFeeUsd: null }), true,  'EUR untouched → true');
  eq(isCommissionNonUsd({ currency: null,   gatewayFeeUsd: null }), true,  'null currency → true');
  eq(isCommissionNonUsd({ currency: '',     gatewayFeeUsd: null }), true,  'empty currency → true');
  eq(isCommissionNonUsd({ currency: 'BTC',  gatewayFeeUsd: 0 }),    false, 'BTC + 0 fee → false (fee present)');
}

console.log('\n▶ 2. Expense non-USD predicate');
{
  eq(isExpenseNonUsd({ currency: 'USD', amountUsd: null }), false, 'USD row → false');
  eq(isExpenseNonUsd({ currency: 'USD', amountUsd: 1.5 }),  false, 'USD + amountUsd → false');
  eq(isExpenseNonUsd({ currency: 'VND', amountUsd: 4.20 }), false, 'VND WITH amountUsd → false (converted at capture)');
  eq(isExpenseNonUsd({ currency: 'VND', amountUsd: null }), true,  'VND w/o amountUsd → true');
  eq(isExpenseNonUsd({ currency: 'EUR', amountUsd: null }), true,  'EUR untouched → true');
  eq(isExpenseNonUsd({ currency: null,  amountUsd: null }), true,  'null currency + null usd → true');
  eq(isExpenseNonUsd({ currency: '',    amountUsd: 0 }),    false, 'amountUsd=0 counts as present (still converted, just zero)');
}

console.log('\n▶ 3. DataHealth aggregate shape');
{
  const health = computeDataHealth({
    commission: [
      { currency: 'USD', gatewayFeeUsd: null },
      { currency: 'USD', gatewayFeeUsd: 0.5 },
      { currency: 'VND', gatewayFeeUsd: null },  // non-USD
      { currency: 'EUR', gatewayFeeUsd: null },  // non-USD
    ],
    expense: [
      { currency: 'USD', amountUsd: null },
      { currency: 'VND', amountUsd: null },      // non-USD
      { currency: 'VND', amountUsd: 4.2 },
      { currency: 'EUR', amountUsd: null },      // non-USD
      { currency: 'JPY', amountUsd: null },      // non-USD
    ],
  });
  eq(health.commissionEntriesTotal,   4, 'commission total = 4');
  eq(health.commissionEntriesNonUsd,  2, 'commission non-USD = 2 (VND + EUR)');
  eq(health.expenseEntriesTotal,      5, 'expense total = 5');
  eq(health.expenseEntriesNonUsd,     3, 'expense non-USD = 3 (VND + EUR + JPY)');
}

console.log('\n▶ 4. Empty-state chip visibility rule (UI contract)');
{
  // Widget shows chip when USD sum = 0 AND nonUsd count > 0.
  const shouldShowChip = (usdSum, nonUsdCount) => usdSum === 0 && nonUsdCount > 0;
  eq(shouldShowChip(0, 0),  false, 'genuinely empty (no rows at all) → no chip');
  eq(shouldShowChip(0, 3),  true,  'zero USD BUT 3 non-USD rows → show chip');
  eq(shouldShowChip(100, 5), false, 'has USD sum, non-USD rows exist → no chip (partial data OK)');
  eq(shouldShowChip(0, 1),  true,  '1 non-USD row triggers chip');
}

console.log('\n▶ 5. Edge · all USD rows → non-USD count 0');
{
  const health = computeDataHealth({
    commission: [
      { currency: 'USD', gatewayFeeUsd: null },
      { currency: 'USD', gatewayFeeUsd: 0.1 },
    ],
    expense: [
      { currency: 'USD', amountUsd: null },
    ],
  });
  eq(health.commissionEntriesNonUsd, 0, 'all USD → 0 non-USD');
  eq(health.expenseEntriesNonUsd,    0, 'all USD → 0 non-USD expense');
}

console.log(`\n═══ RESULT: ${pass} pass, ${fail} fail ═══`);
if (fail > 0) process.exit(1);
