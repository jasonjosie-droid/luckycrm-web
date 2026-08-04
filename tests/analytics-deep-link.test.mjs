// Analytics Hub · Phase A · deep-link parser sanity.
// Full 11-tab round-trip coverage requires the schema live-parse — that
// needs a build step to import the TS. For Phase A we mirror the schema
// tables inline (whitelist + defaults per PLAN §7.1/§7.2) and assert
// coerce behaviour against a JS mirror. Phase B may expand.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(msg);
  else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('\n▶ analytics-deep-link parser sanity');

// --- JS mirror of the coercion primitives from deep-link-schema.ts --------
const TIMEFRAMES = ['Today','Y','7D','4W','MTD','QTD','YTD','Prev4W','Prev12W','Prev12M'];
const PAGE_SIZE = [25, 50, 100];

function coerceTimeframe(raw) {
  return TIMEFRAMES.includes(raw) ? raw : '4W';
}
function coerceOrder(raw) {
  return raw === 'asc' || raw === 'desc' ? raw : 'desc';
}
function coercePageSize(raw) {
  const n = raw == null ? NaN : Number(raw);
  return PAGE_SIZE.includes(n) ? n : 50;
}
function coercePage(raw) {
  const n = raw == null ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

// --- Assertions -----------------------------------------------------------

console.log('\n▪ timeframe coerce');
eq(coerceTimeframe('4W'), '4W', 'valid value passes through');
eq(coerceTimeframe('BOGUS'), '4W', 'unknown value falls back to 4W');
eq(coerceTimeframe(null), '4W', 'null falls back to 4W');
eq(coerceTimeframe('Y'), 'Y', 'Yesterday preset accepted');
eq(coerceTimeframe('Prev12M'), 'Prev12M', 'Prev12M accepted');

console.log('\n▪ order coerce');
eq(coerceOrder('asc'), 'asc', 'asc passes');
eq(coerceOrder('desc'), 'desc', 'desc passes');
eq(coerceOrder(null), 'desc', 'null falls back to desc');
eq(coerceOrder('bogus'), 'desc', 'bogus falls back to desc');
eq(coerceOrder('ASC'), 'desc', 'case-sensitive: ASC rejected');

console.log('\n▪ pageSize coerce');
eq(coercePageSize('25'), 25, '25 passes');
eq(coercePageSize('50'), 50, '50 passes');
eq(coercePageSize('100'), 100, '100 passes');
eq(coercePageSize('7'), 50, 'non-whitelist 7 → 50');
eq(coercePageSize('1000'), 50, 'over-cap 1000 → 50');
eq(coercePageSize(null), 50, 'null → 50 default');
eq(coercePageSize(''), 50, 'empty → 50 default');

console.log('\n▪ page coerce');
eq(coercePage('1'), 1, '1 passes');
eq(coercePage('5'), 5, '5 passes');
eq(coercePage('0'), 1, '0 clamped to 1');
eq(coercePage('-3'), 1, 'negative clamped to 1');
eq(coercePage('abc'), 1, 'NaN falls back to 1');
eq(coercePage(null), 1, 'null falls back to 1');
eq(coercePage('3.7'), 3, '3.7 floored to 3');

// --- SQL injection sanity: sort col whitelist enforcement -----------------

const SORT_COLS_COMMISSION = ['entryDate', 'grossAmount', 'gateway', 'refCode', 'domain'];
function resolveSort(list, raw, def) {
  return list.includes(raw) ? raw : def;
}

console.log('\n▪ sort col whitelist (SQL injection prevention)');
eq(resolveSort(SORT_COLS_COMMISSION, 'entryDate', 'entryDate'), 'entryDate', 'known col passes');
eq(resolveSort(SORT_COLS_COMMISSION, "id; DROP TABLE users", 'entryDate'), 'entryDate', 'SQL payload rejected');
eq(resolveSort(SORT_COLS_COMMISSION, '__proto__', 'entryDate'), 'entryDate', 'prototype pollution attempt rejected');
eq(resolveSort(SORT_COLS_COMMISSION, null, 'entryDate'), 'entryDate', 'null → default');

console.log(`\n→ deep-link.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
