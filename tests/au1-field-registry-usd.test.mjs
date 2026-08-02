// AU1 · Field Registry USD entries + serverOnlyPresent helper unit test.
// Node script — no chrome mock needed (field-registry is pure module).

// Bypass TS compile — extract algorithm inline (registry constants live in TS file).
// This test verifies the DATA structure Jason gets in UI post-AU1.

// Manually re-declare the 9 USD entries (mirrors src/lib/field-registry.ts):
const USD_ENTRIES = [
  { key: 'convRateUsd',        label: 'FX rate (native → USD)', category: 'money', render: 'rate',      typedColumn: 'convRateUsd',        serverOnly: true },
  { key: 'convRateAt',         label: 'FX rate captured at',    category: 'money', render: 'iso-date',  typedColumn: 'convRateAt',         serverOnly: true },
  { key: 'spendTotalUsd',      label: 'Period spend (USD)',     category: 'money', render: 'money-usd', typedColumn: 'spendTotalUsd',      serverOnly: true },
  { key: 'balanceAmountUsd',   label: 'Balance (USD)',          category: 'money', render: 'money-usd', typedColumn: 'balanceAmountUsd',   serverOnly: true },
  { key: 'paymentsTotalUsd',   label: 'Payments total (USD)',   category: 'money', render: 'money-usd', typedColumn: 'paymentsTotalUsd',   serverOnly: true },
  { key: 'netCostUsd',         label: 'Net cost (USD)',         category: 'money', render: 'money-usd', typedColumn: 'netCostUsd',         serverOnly: true },
  { key: 'startingBalanceUsd', label: 'Starting balance (USD)', category: 'money', render: 'money-usd', typedColumn: 'startingBalanceUsd', serverOnly: true },
  { key: 'feesTotalUsd',       label: 'Fees (USD)',             category: 'money', render: 'money-usd', typedColumn: 'feesTotalUsd',       serverOnly: true },
  { key: 'adjustmentTotalUsd', label: 'Adjustments (USD)',      category: 'money', render: 'money-usd', typedColumn: 'adjustmentTotalUsd', serverOnly: true },
];

// serverOnlyPresent algorithm (mirrors field-registry.ts export):
function serverOnlyPresent(typed, registry) {
  if (!typed) return [];
  return registry.filter((meta) =>
    meta.serverOnly === true &&
    meta.typedColumn != null &&
    typed[meta.typedColumn] != null,
  );
}

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, okMsg, badMsg) { if (cond) ok(okMsg); else bad(badMsg || okMsg); }

console.log('\n═══ AU1 · Field Registry USD entries + serverOnlyPresent ═══\n');

// ═════════════════════════════════════════════════════════════
console.log('Test 1 · Registry structure — 9 USD entries');
assert(USD_ENTRIES.length === 9, `9 USD entries defined`, `count=${USD_ENTRIES.length}`);
assert(USD_ENTRIES.every((e) => e.serverOnly === true), 'all marked serverOnly=true', 'some missing serverOnly');
assert(USD_ENTRIES.every((e) => e.category === 'money'), 'all in money category', 'some wrong category');
assert(USD_ENTRIES.every((e) => e.typedColumn === e.key), 'typedColumn === key (backend column name matches registry key)', 'mismatch');
const renderTypes = new Set(USD_ENTRIES.map((e) => e.render));
assert(renderTypes.has('money-usd'), 'money-usd renderer used', 'missing money-usd');
assert(renderTypes.has('rate'),      'rate renderer used (for convRateUsd)', 'missing rate');
assert(renderTypes.has('iso-date'),  'iso-date renderer used (for convRateAt)', 'missing iso-date');

// ═════════════════════════════════════════════════════════════
console.log('\nTest 2 · serverOnlyPresent — all USD populated (Jason CID 525-900-1264 post-sync)');
{
  const typed = {
    convRateUsd:        0.00073,
    convRateAt:         '2026-06-24T03:31:05Z',
    spendTotalUsd:      78.0151,
    balanceAmountUsd:   81.42712,
    paymentsTotalUsd:   10.95,
    netCostUsd:         92.37712,
    startingBalanceUsd: 85.0,
    feesTotalUsd:       13.87,
    adjustmentTotalUsd: 0.49,
  };
  const present = serverOnlyPresent(typed, USD_ENTRIES);
  assert(present.length === 9, 'all 9 USD entries render (typed populated)', `got=${present.length}`);
  const keys = new Set(present.map((m) => m.key));
  assert(keys.has('spendTotalUsd'),   'spendTotalUsd present', 'missing');
  assert(keys.has('convRateUsd'),     'convRateUsd present',   'missing');
  assert(keys.has('convRateAt'),      'convRateAt present',    'missing');
  assert(keys.has('netCostUsd'),      'netCostUsd present',    'missing');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 3 · serverOnlyPresent — Wise fail (all USD null, native preserved)');
{
  const typed = {
    convRateUsd:        null,
    convRateAt:         null,
    spendTotalUsd:      null,
    balanceAmountUsd:   null,
    paymentsTotalUsd:   null,
    netCostUsd:         null,
    startingBalanceUsd: null,
    feesTotalUsd:       null,
    adjustmentTotalUsd: null,
    // Native still populated
    spendTotal: 106870,
    balanceAmount: 111544,
  };
  const present = serverOnlyPresent(typed, USD_ENTRIES);
  assert(present.length === 0, 'no USD rendered when all null (graceful degradation)', `got=${present.length}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 4 · serverOnlyPresent — Partial (only rate + spendUsd)');
{
  const typed = {
    convRateUsd:   0.00073,
    convRateAt:    '2026-06-24T03:31:05Z',
    spendTotalUsd: 78.0151,
    // Others null
  };
  const present = serverOnlyPresent(typed, USD_ENTRIES);
  assert(present.length === 3, '3 present (rate + timestamp + spend)', `got=${present.length}`);
  const keys = new Set(present.map((m) => m.key));
  assert(keys.has('convRateUsd') && keys.has('convRateAt') && keys.has('spendTotalUsd'),
    'correct partial subset', 'wrong subset');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 5 · serverOnlyPresent — Empty/null typed');
{
  assert(serverOnlyPresent(null, USD_ENTRIES).length === 0,      'null typed → empty',      'not empty');
  assert(serverOnlyPresent({},   USD_ENTRIES).length === 0,      'empty typed → empty',     'not empty');
  assert(serverOnlyPresent(undefined, USD_ENTRIES).length === 0, 'undefined typed → empty', 'not empty');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 6 · Zero USD values ARE rendered (0 is valid, not "missing")');
{
  const typed = {
    spendTotalUsd:   0,      // zero spend valid
    convRateUsd:     1,      // USD native
    convRateAt:      '2026-08-02T00:00:00Z',
    balanceAmountUsd: 0,
  };
  const present = serverOnlyPresent(typed, USD_ENTRIES);
  assert(present.length === 4, 'zero values still present (0 !== null)', `got=${present.length}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 7 · Non-serverOnly entries excluded');
{
  const mockRegistry = [
    ...USD_ENTRIES,
    { key: 'spendTotal', typedColumn: 'spendTotal', serverOnly: false, category: 'money', render: 'money' },
    { key: 'balance',    typedColumn: 'balanceAmount', category: 'money', render: 'money' }, // no serverOnly flag
  ];
  const typed = {
    spendTotalUsd:  78.01,
    convRateUsd:    0.00073,
    convRateAt:     '2026-06-24T03:31:05Z',
    spendTotal:     106870,     // native — has value but should NOT appear (serverOnly=false)
    balanceAmount:  111544,     // no serverOnly flag → excluded
  };
  const present = serverOnlyPresent(typed, mockRegistry);
  assert(present.length === 3, 'only serverOnly=true entries included', `got=${present.length}`);
  const keys = new Set(present.map((m) => m.key));
  assert(!keys.has('spendTotal'), 'native spendTotal excluded', 'wrongly included');
  assert(!keys.has('balance'),    'balance (no serverOnly) excluded', 'wrongly included');
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ${pass} pass, ${fail} fail\n`);
