// AU3 · Currency mode swap correctness test.
// Verify:
//  - pickMoney(): native mode always native; usd mode → USD or muted-fallback when Wise fail
//  - AutoStats swap logic mirror: mode=usd + usdCounterpart + typed[usd] != null → swap
//  - AccountsTableClient sort key selection per mode
//  - MoneyStat display logic

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, okMsg, badMsg) { if (cond) ok(okMsg); else bad(badMsg || okMsg); }

// ═════════════════════════════════════════════════════════════
// Mirror pickMoney() from AccountsTableClient.tsx
function toNum(v) {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
function pickMoney(mode, native, usd, nativeCurrency) {
  const n = toNum(native);
  const u = toNum(usd);
  if (mode === 'usd' && u != null) return { value: u, currency: 'USD', muted: false };
  if (mode === 'usd' && u == null && n != null) return { value: n, currency: nativeCurrency, muted: true };
  return { value: n, currency: nativeCurrency, muted: false };
}

// ═════════════════════════════════════════════════════════════
// Mirror AutoStats swap logic
function swapDecision(mode, meta, typed, registryByKey) {
  if (mode !== 'usd') return { action: 'render-native' };
  if (meta.render !== 'money') return { action: 'render-native' };
  if (!meta.usdCounterpart) return { action: 'render-native' };
  const sibling = registryByKey[meta.usdCounterpart];
  if (!sibling?.typedColumn) return { action: 'render-native' };
  const usdVal = typed[sibling.typedColumn];
  if (usdVal == null) return { action: 'fallback-native' };
  return { action: 'swap-to-usd', value: usdVal, render: 'money-usd' };
}
function serverOnlyGate(mode, meta) {
  if (mode === 'native') return 'hide'; // hide all serverOnly rows in native mode
  if (mode === 'usd' && meta.render === 'money-usd') return 'hide'; // already swapped
  return 'show'; // rate/iso-date in USD mode
}

// ═════════════════════════════════════════════════════════════
// Mirror AccountsTableClient sort keys
function sortValue(mode, key, row) {
  switch (key) {
    case 'balance':       return mode === 'usd' ? (row.balanceAmountUsd ?? -1) : (row.balanceAmount || 0);
    case 'threshold':     return row.currentThresholdAmount || 0;
    case 'totalSpend':    return mode === 'usd' ? (row.spendTotalUsd    ?? -1) : (row.totalSpendAmount || 0);
    case 'spendTotal':    return mode === 'usd' ? (row.spendTotalUsd    ?? -1) : (row.spendTotal || 0);
    case 'paymentsTotal': return mode === 'usd' ? (row.paymentsTotalUsd ?? -1) : (row.paymentsTotal || 0);
    default: return 0;
  }
}

console.log('\n═══ AU3 · Currency mode swap correctness ═══\n');

// ═════════════════════════════════════════════════════════════
console.log('Test 1 · pickMoney native mode — always native');
{
  const r = pickMoney('native', 106870, 78.01, 'KRW');
  assert(r.value === 106870, 'value = 106870 KRW');
  assert(r.currency === 'KRW', 'currency = KRW');
  assert(r.muted === false, 'not muted');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 2 · pickMoney USD mode — USD present');
{
  const r = pickMoney('usd', 106870, 78.01, 'KRW');
  assert(r.value === 78.01, 'value = 78.01 USD');
  assert(r.currency === 'USD', 'currency = USD');
  assert(r.muted === false, 'not muted');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 3 · pickMoney USD mode — Wise fail (USD null) → native fallback muted');
{
  const r = pickMoney('usd', 5000000, null, 'VND');
  assert(r.value === 5000000, 'fallback to native VND 5M');
  assert(r.currency === 'VND', 'currency = VND');
  assert(r.muted === true, 'muted flag set (USD unavailable)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 4 · pickMoney USD mode — both null');
{
  const r = pickMoney('usd', null, null, 'KRW');
  assert(r.value === null, 'value = null');
  assert(r.muted === false, 'not muted (nothing to show)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 5 · pickMoney string decimal coercion (Prisma Decimal)');
{
  const r = pickMoney('usd', '106870', '78.01', 'KRW');
  assert(r.value === 78.01, 'string USD parsed to number');
  assert(r.currency === 'USD', 'currency = USD');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 6 · AutoStats swap — native field with usdCounterpart, mode=usd, USD present');
{
  const registryByKey = {
    balance:          { key: 'balance',          render: 'money', typedColumn: 'balanceAmount', usdCounterpart: 'balanceAmountUsd' },
    balanceAmountUsd: { key: 'balanceAmountUsd', render: 'money-usd', typedColumn: 'balanceAmountUsd', serverOnly: true },
  };
  const typed = { balanceAmount: 111544, balanceAmountUsd: 81.43 };
  const decision = swapDecision('usd', registryByKey.balance, typed, registryByKey);
  assert(decision.action === 'swap-to-usd', `action=${decision.action}`);
  assert(decision.value === 81.43, 'swap value = 81.43');
  assert(decision.render === 'money-usd', 'render forced money-usd');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 7 · AutoStats swap — mode=native → no swap');
{
  const registryByKey = {
    balance:          { key: 'balance',          render: 'money', typedColumn: 'balanceAmount', usdCounterpart: 'balanceAmountUsd' },
    balanceAmountUsd: { key: 'balanceAmountUsd', render: 'money-usd', typedColumn: 'balanceAmountUsd', serverOnly: true },
  };
  const typed = { balanceAmount: 111544, balanceAmountUsd: 81.43 };
  const decision = swapDecision('native', registryByKey.balance, typed, registryByKey);
  assert(decision.action === 'render-native', 'native mode → render-native');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 8 · AutoStats swap — mode=usd + USD null → fallback-native');
{
  const registryByKey = {
    balance:          { key: 'balance', render: 'money', typedColumn: 'balanceAmount', usdCounterpart: 'balanceAmountUsd' },
    balanceAmountUsd: { key: 'balanceAmountUsd', render: 'money-usd', typedColumn: 'balanceAmountUsd', serverOnly: true },
  };
  const typed = { balanceAmount: 5000000, balanceAmountUsd: null };
  const decision = swapDecision('usd', registryByKey.balance, typed, registryByKey);
  assert(decision.action === 'fallback-native', `fallback expected, got ${decision.action}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 9 · AutoStats swap — field without usdCounterpart (threshold)');
{
  const registryByKey = {
    threshold: { key: 'threshold', render: 'money', typedColumn: 'paymentThresholdAmount' /* no usdCounterpart */ },
  };
  const typed = { paymentThresholdAmount: 100 };
  const decision = swapDecision('usd', registryByKey.threshold, typed, registryByKey);
  assert(decision.action === 'render-native', 'no counterpart → render-native even in USD mode');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 10 · ServerOnly row gate — native mode hides all');
{
  const rateMeta   = { key: 'convRateUsd',   render: 'rate',      serverOnly: true };
  const usdMeta    = { key: 'spendTotalUsd', render: 'money-usd', serverOnly: true };
  const dateMeta   = { key: 'convRateAt',    render: 'iso-date',  serverOnly: true };
  assert(serverOnlyGate('native', rateMeta) === 'hide', 'native mode: rate hidden');
  assert(serverOnlyGate('native', usdMeta)  === 'hide', 'native mode: money-usd hidden');
  assert(serverOnlyGate('native', dateMeta) === 'hide', 'native mode: iso-date hidden');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 11 · ServerOnly row gate — USD mode shows rate/date, hides money-usd (swap handled)');
{
  const rateMeta = { key: 'convRateUsd',   render: 'rate',      serverOnly: true };
  const usdMeta  = { key: 'spendTotalUsd', render: 'money-usd', serverOnly: true };
  const dateMeta = { key: 'convRateAt',    render: 'iso-date',  serverOnly: true };
  assert(serverOnlyGate('usd', rateMeta) === 'show', 'USD mode: rate shown (context)');
  assert(serverOnlyGate('usd', usdMeta)  === 'hide', 'USD mode: money-usd hidden (already swapped)');
  assert(serverOnlyGate('usd', dateMeta) === 'show', 'USD mode: iso-date shown (context)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 12 · Accounts table sort — native mode sorts by native');
{
  const rows = [
    { cid: 'A', balanceAmount: 500,     balanceAmountUsd: 500 },
    { cid: 'B', balanceAmount: 106870,  balanceAmountUsd: 78.01 },  // KRW big native, small USD
    { cid: 'C', balanceAmount: 5000000, balanceAmountUsd: null },   // VND huge native, USD fail
  ];
  const sorted = [...rows].sort((a, b) => sortValue('native', 'balance', b) - sortValue('native', 'balance', a));
  assert(sorted[0].cid === 'C', `native sort #1 = C (VND 5M), got ${sorted[0].cid}`);
  assert(sorted[1].cid === 'B', `native sort #2 = B (KRW 106870), got ${sorted[1].cid}`);
  assert(sorted[2].cid === 'A', `native sort #3 = A (USD 500), got ${sorted[2].cid}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 13 · Accounts table sort — USD mode sorts by USD, null goes last');
{
  const rows = [
    { cid: 'A', balanceAmount: 500,     balanceAmountUsd: 500 },
    { cid: 'B', balanceAmount: 106870,  balanceAmountUsd: 78.01 },
    { cid: 'C', balanceAmount: 5000000, balanceAmountUsd: null },   // Wise fail → -1 sort key
  ];
  const sorted = [...rows].sort((a, b) => sortValue('usd', 'balance', b) - sortValue('usd', 'balance', a));
  assert(sorted[0].cid === 'A', `USD sort #1 = A (USD 500), got ${sorted[0].cid}`);
  assert(sorted[1].cid === 'B', `USD sort #2 = B (USD 78.01), got ${sorted[1].cid}`);
  assert(sorted[2].cid === 'C', `USD sort #3 = C (Wise fail, ranked last via -1), got ${sorted[2].cid}`);
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 14 · Accounts table sort — threshold always native (no USD counterpart)');
{
  const rows = [
    { cid: 'A', currentThresholdAmount: 100 },
    { cid: 'B', currentThresholdAmount: 500 },
    { cid: 'C', currentThresholdAmount: null },
  ];
  const sortedUsd    = [...rows].sort((a, b) => sortValue('usd', 'threshold', b) - sortValue('usd', 'threshold', a));
  const sortedNative = [...rows].sort((a, b) => sortValue('native', 'threshold', b) - sortValue('native', 'threshold', a));
  assert(sortedUsd[0].cid === 'B',    'USD mode threshold: B (500) first');
  assert(sortedNative[0].cid === 'B', 'native mode threshold: B (500) first');
  assert(sortedUsd[0].cid === sortedNative[0].cid, 'threshold sort identical in both modes (no swap)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 15 · localStorage persistence contract — mode key');
{
  // Mirror context contract
  const LS_KEY = 'lp-currency-mode';
  const validModes = ['native', 'usd'];
  const stored = 'usd';
  const restored = validModes.includes(stored) ? stored : 'native';
  assert(LS_KEY === 'lp-currency-mode', 'localStorage key = lp-currency-mode');
  assert(restored === 'usd', 'restore valid mode');
  const badStored = 'krw'; // unsupported
  const restoredBad = validModes.includes(badStored) ? badStored : 'native';
  assert(restoredBad === 'native', 'invalid stored value → default native');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 16 · MoneyStat display logic — usingUsd flag');
{
  // Mirror MoneyStat.tsx render decision
  function moneyStatDecide(mode, native, usd) {
    const n = toNum(native);
    const u = toNum(usd);
    const usingUsd = mode === 'usd' && u != null;
    const usdFallback = mode === 'usd' && u == null && n != null;
    const displayValue = usingUsd ? u : n;
    const displayCurrency = usingUsd ? 'USD' : 'native';
    return { usingUsd, usdFallback, displayValue, displayCurrency };
  }
  const a = moneyStatDecide('usd', 106870, 78.01);
  assert(a.usingUsd === true, 'usd mode + usd present → usingUsd');
  assert(a.displayValue === 78.01, 'value = USD');

  const b = moneyStatDecide('usd', 5000000, null);
  assert(b.usdFallback === true, 'usd mode + usd null → usdFallback');
  assert(b.displayValue === 5000000, 'fallback to native');

  const c = moneyStatDecide('native', 106870, 78.01);
  assert(c.usingUsd === false, 'native mode never usingUsd');
  assert(c.displayValue === 106870, 'value = native');

  const d = moneyStatDecide('usd', null, null);
  assert(d.usingUsd === false && d.usdFallback === false, 'both null → no flags');
  assert(d.displayValue === null, 'no value');
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ${pass} pass, ${fail} fail\n`);
