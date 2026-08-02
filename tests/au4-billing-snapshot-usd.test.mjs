// AU4 · BillingSnapshot USD frozen compute + chart data + snapshot table.
// Verify:
//  - Snapshot USD compute mirrors accountData (balanceAmountUsd + totalSpendAmountUsd = native × rate)
//  - Backfill SQL semantics (native × parent account rate, null-safe)
//  - BillingHistoryChart series shape per mode (native / usd)
//  - BillingSnapshotTable pick logic (mirrors AccountsTableClient pickMoney)

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, okMsg, badMsg) { if (cond) ok(okMsg); else bad(badMsg || okMsg); }
function assertClose(actual, expected, epsilon, msg) {
  if (actual == null || expected == null) return bad(`${msg} — null value (a=${actual}, e=${expected})`);
  const diff = Math.abs(actual - expected);
  if (diff <= epsilon) ok(`${msg} (${actual} ≈ ${expected})`);
  else bad(`${msg} expected ${expected}, got ${actual}, diff ${diff}`);
}

function toNum(v) {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// ═════════════════════════════════════════════════════════════
// Mirror sync-upsert snapshot USD compute
function computeSnapshotUsd(accountData) {
  const rate = accountData.convRateUsd;
  const nativeTotalSpend = accountData.totalSpendAmount;
  const totalSpendAmountUsd = (rate != null && nativeTotalSpend != null)
    ? Number((nativeTotalSpend * rate).toFixed(6))
    : null;
  return {
    convRateUsd: rate,
    convRateAt:  accountData.convRateAt,
    balanceAmountUsd:    accountData.balanceAmountUsd,
    totalSpendAmountUsd,
  };
}

// ═════════════════════════════════════════════════════════════
// Mirror BillingSnapshotTable pick()
function pick(mode, native, usd, nativeCurrency) {
  const n = toNum(native);
  const u = toNum(usd);
  if (mode === 'usd' && u != null) return { value: u, currency: 'USD', muted: false };
  if (mode === 'usd' && u == null && n != null) return { value: n, currency: nativeCurrency, muted: true };
  return { value: n, currency: nativeCurrency, muted: false };
}

// ═════════════════════════════════════════════════════════════
// Mirror BillingHistoryChart series build
function chartSeries(mode, snapshots) {
  const usd = mode === 'usd';
  return snapshots.map((s) => ({
    at: (s.capturedAt || '').slice(0, 16).replace('T', ' '),
    balance:   usd ? (toNum(s.balanceAmountUsd)    ?? 0) : (toNum(s.balanceAmount)    ?? 0),
    threshold: toNum(s.currentThresholdAmount) ?? 0,
    spend:     usd ? (toNum(s.totalSpendAmountUsd) ?? 0) : (toNum(s.totalSpendAmount) ?? 0),
    _rate:     s.convRateUsd,
  }));
}

// ═════════════════════════════════════════════════════════════
// Mirror backfill SQL
function backfillSnapshot(snap, parentAccount) {
  if (parentAccount.convRateUsd == null) return snap; // no rate to apply
  return {
    ...snap,
    convRateUsd:         parentAccount.convRateUsd,
    convRateAt:          parentAccount.convRateAt,
    balanceAmountUsd:    snap.balanceAmount    != null ? Number((snap.balanceAmount    * parentAccount.convRateUsd).toFixed(6)) : null,
    totalSpendAmountUsd: snap.totalSpendAmount != null ? Number((snap.totalSpendAmount * parentAccount.convRateUsd).toFixed(6)) : null,
  };
}

console.log('\n═══ AU4 · BillingSnapshot USD frozen ═══\n');

// ═════════════════════════════════════════════════════════════
console.log('Test 1 · Snapshot USD compute — KRW (Jason CID 525-900-1264)');
{
  const accountData = {
    convRateUsd: 0.00073,
    convRateAt: new Date('2026-08-02T14:30:00Z'),
    balanceAmount: 111544,
    totalSpendAmount: 106870,
    balanceAmountUsd: 81.42712,      // already computed by computeUsdFrozen
  };
  const r = computeSnapshotUsd(accountData);
  assert(r.convRateUsd === 0.00073,             'convRateUsd frozen');
  assert(r.convRateAt instanceof Date,          'convRateAt frozen');
  assertClose(r.balanceAmountUsd, 81.42712, 0.001, 'balanceAmountUsd = pre-computed');
  assertClose(r.totalSpendAmountUsd, 78.0151, 0.001, 'totalSpendAmountUsd = totalSpendAmount × rate');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 2 · Snapshot USD compute — USD account (rate = 1)');
{
  const accountData = {
    convRateUsd: 1,
    convRateAt:  new Date(),
    balanceAmount: 500,
    totalSpendAmount: 1000,
    balanceAmountUsd: 500,
  };
  const r = computeSnapshotUsd(accountData);
  assert(r.balanceAmountUsd === 500,         'USD account balance USD = 500');
  assert(r.totalSpendAmountUsd === 1000,     'USD account spend USD = 1000');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 3 · Snapshot USD compute — Wise fail (rate null)');
{
  const accountData = {
    convRateUsd: null,
    convRateAt:  null,
    balanceAmount: 5000000,
    totalSpendAmount: 3000000,
    balanceAmountUsd: null,
  };
  const r = computeSnapshotUsd(accountData);
  assert(r.convRateUsd === null,          'rate null');
  assert(r.balanceAmountUsd === null,     'balance USD null');
  assert(r.totalSpendAmountUsd === null,  'total spend USD null (native × null = null)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 4 · Snapshot USD compute — rate present but native null');
{
  const accountData = {
    convRateUsd: 0.024,
    convRateAt: new Date(),
    balanceAmount: null,
    totalSpendAmount: null,
    balanceAmountUsd: null,
  };
  const r = computeSnapshotUsd(accountData);
  assert(r.convRateUsd === 0.024,       'rate preserved');
  assert(r.balanceAmountUsd === null,   'balance null when native null');
  assert(r.totalSpendAmountUsd === null,'spend null when native null');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 5 · Backfill migration — parent has rate → snapshot filled');
{
  const parent = { convRateUsd: 0.00073, convRateAt: new Date('2026-08-02T00:00:00Z') };
  const snap = {
    balanceAmount: 111544,
    totalSpendAmount: 106870,
    currentThresholdAmount: 200000,
    convRateUsd: null, convRateAt: null,
    balanceAmountUsd: null, totalSpendAmountUsd: null,
  };
  const backfilled = backfillSnapshot(snap, parent);
  assert(backfilled.convRateUsd === 0.00073, 'rate backfilled from parent');
  assertClose(backfilled.balanceAmountUsd,    81.42712, 0.001, 'balance USD backfilled');
  assertClose(backfilled.totalSpendAmountUsd, 78.0151,  0.001, 'spend USD backfilled');
  assert(backfilled.currentThresholdAmount === 200000, 'threshold untouched (no USD counterpart)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 6 · Backfill migration — parent has no rate → snapshot untouched');
{
  const parent = { convRateUsd: null, convRateAt: null };
  const snap = { balanceAmount: 111544, totalSpendAmount: 106870, convRateUsd: null, balanceAmountUsd: null, totalSpendAmountUsd: null };
  const backfilled = backfillSnapshot(snap, parent);
  assert(backfilled.balanceAmountUsd === null,    'balance USD null (no parent rate)');
  assert(backfilled.totalSpendAmountUsd === null, 'spend USD null (no parent rate)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 7 · Backfill migration — snapshot native null but parent has rate');
{
  const parent = { convRateUsd: 0.024, convRateAt: new Date() };
  const snap = { balanceAmount: null, totalSpendAmount: 10000, convRateUsd: null, balanceAmountUsd: null, totalSpendAmountUsd: null };
  const backfilled = backfillSnapshot(snap, parent);
  assert(backfilled.convRateUsd === 0.024,       'rate applied');
  assert(backfilled.balanceAmountUsd === null,   'balance USD null (native was null)');
  assertClose(backfilled.totalSpendAmountUsd, 240, 0.001, 'spend USD = 10000 × 0.024');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 8 · Chart series — native mode uses native columns');
{
  const snapshots = [
    { capturedAt: '2026-06-01T00:00:00Z', balanceAmount: 100000, currentThresholdAmount: 50000, totalSpendAmount: 80000, balanceAmountUsd: 73, totalSpendAmountUsd: 58.4, convRateUsd: 0.00073 },
    { capturedAt: '2026-06-15T00:00:00Z', balanceAmount: 111544, currentThresholdAmount: 50000, totalSpendAmount: 106870, balanceAmountUsd: 81.43, totalSpendAmountUsd: 78.01, convRateUsd: 0.00073 },
  ];
  const s = chartSeries('native', snapshots);
  assert(s.length === 2, '2 points');
  assert(s[0].balance === 100000,   'native balance point 1 = 100000');
  assert(s[1].balance === 111544,   'native balance point 2 = 111544');
  assert(s[0].spend   === 80000,    'native spend point 1');
  assert(s[1].spend   === 106870,   'native spend point 2');
  assert(s[0].threshold === 50000,  'threshold always native');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 9 · Chart series — USD mode uses USD columns');
{
  const snapshots = [
    { capturedAt: '2026-06-01T00:00:00Z', balanceAmount: 100000, currentThresholdAmount: 50000, totalSpendAmount: 80000, balanceAmountUsd: 73, totalSpendAmountUsd: 58.4, convRateUsd: 0.00073 },
    { capturedAt: '2026-06-15T00:00:00Z', balanceAmount: 111544, currentThresholdAmount: 50000, totalSpendAmount: 106870, balanceAmountUsd: 81.43, totalSpendAmountUsd: 78.01, convRateUsd: 0.00073 },
  ];
  const s = chartSeries('usd', snapshots);
  assert(s[0].balance === 73,       'USD balance point 1 = 73');
  assert(s[1].balance === 81.43,    'USD balance point 2 = 81.43');
  assert(s[0].spend   === 58.4,     'USD spend point 1');
  assert(s[1].spend   === 78.01,    'USD spend point 2');
  assert(s[0].threshold === 50000,  'threshold still native (no USD counterpart)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 10 · Chart series — USD mode + missing USD → renders as 0 (data gap signal)');
{
  const snapshots = [
    { capturedAt: '2026-01-01T00:00:00Z', balanceAmount: 100000, totalSpendAmount: 80000, balanceAmountUsd: null, totalSpendAmountUsd: null }, // pre-AU4
    { capturedAt: '2026-06-01T00:00:00Z', balanceAmount: 111544, totalSpendAmount: 106870, balanceAmountUsd: 81.43, totalSpendAmountUsd: 78.01 },
  ];
  const s = chartSeries('usd', snapshots);
  assert(s[0].balance === 0, 'pre-AU4 snapshot balance = 0 in USD mode (data gap)');
  assert(s[0].spend   === 0, 'pre-AU4 snapshot spend = 0 in USD mode');
  assert(s[1].balance === 81.43, 'AU4+ snapshot balance = 81.43');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 11 · Snapshot table pick — native mode');
{
  const r = pick('native', 111544, 81.43, 'KRW');
  assert(r.value === 111544 && r.currency === 'KRW' && r.muted === false, 'native → KRW value');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 12 · Snapshot table pick — USD mode with USD present');
{
  const r = pick('usd', 111544, 81.43, 'KRW');
  assert(r.value === 81.43 && r.currency === 'USD' && r.muted === false, 'USD present → USD value');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 13 · Snapshot table pick — USD mode with USD null → muted native fallback');
{
  const r = pick('usd', 111544, null, 'KRW');
  assert(r.value === 111544, 'fallback to native');
  assert(r.currency === 'KRW', 'currency = native');
  assert(r.muted === true, 'muted flag set');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 14 · Snapshot table pick — both null');
{
  const r = pick('usd', null, null, 'KRW');
  assert(r.value === null, 'null value');
  assert(r.muted === false, 'not muted (nothing to fall back to)');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 15 · Historical fidelity — different rates at different capture times');
{
  // June: rate 0.00073, October: rate 0.00068. Same native balance evolves differently in USD.
  const snapshots = [
    { capturedAt: '2026-06-01T00:00:00Z', balanceAmount: 100000, balanceAmountUsd: 73,  convRateUsd: 0.00073 },
    { capturedAt: '2026-10-01T00:00:00Z', balanceAmount: 100000, balanceAmountUsd: 68,  convRateUsd: 0.00068 },
  ];
  const s = chartSeries('usd', snapshots);
  assert(s[0].balance === 73, 'June snapshot USD = 73 (frozen June rate)');
  assert(s[1].balance === 68, 'October snapshot USD = 68 (frozen October rate)');
  assert(s[0]._rate === 0.00073 && s[1]._rate === 0.00068, 'rate stamps preserved for audit');
}

// ═════════════════════════════════════════════════════════════
console.log('\nTest 16 · Rounding — 6-decimal precision');
{
  // 12345 × 0.00073333 = 9.052946485 → toFixed(6) = 9.052946
  const r = computeSnapshotUsd({
    convRateUsd: 0.00073333, convRateAt: new Date(),
    balanceAmount: 12345, totalSpendAmount: 12345,
    balanceAmountUsd: Number((12345 * 0.00073333).toFixed(6)),
  });
  const expected = Number((12345 * 0.00073333).toFixed(6));
  assertClose(r.totalSpendAmountUsd, expected, 0.000001, 'totalSpend rounded to 6 decimals');
  // Verify the value has at most 6 decimals
  const str = r.totalSpendAmountUsd.toString();
  const decimals = str.includes('.') ? str.split('.')[1].length : 0;
  assert(decimals <= 6, `at most 6 decimals (got ${decimals}: ${str})`);
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ${pass} pass, ${fail} fail\n`);
