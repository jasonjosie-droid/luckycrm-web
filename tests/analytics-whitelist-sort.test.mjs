// Analytics Hub · Phase A · sort column whitelist sanity (FIX-F6).
// SQL injection payload → fallback to default. Case-sensitive match.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(msg);
  else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('\n▶ analytics-whitelist-sort sanity');

// JS mirror of SORT_COLS + DEFAULT_SORT (from src/lib/analytics/deep-link-schema.ts).
const SORT_COLS = {
  'commission':         ['entryDate', 'grossAmount', 'gateway', 'refCode', 'domain'],
  'cid-risk':           ['balanceUsd', 'balanceNative', 'lastPaymentDate', 'closedAt', 'cid'],
  'employees-tasks':    ['dueAt', 'priority', 'title'],
};
const DEFAULT_SORT = {
  'commission':         { col: 'entryDate',   order: 'desc' },
  'cid-risk':           { col: 'balanceUsd',  order: 'asc' },
  'employees-tasks':    { col: 'dueAt',       order: 'asc' },
};

function resolveSort(tab, rawCol, rawOrder) {
  const list = SORT_COLS[tab];
  const def = DEFAULT_SORT[tab];
  const col = list && list.includes(rawCol) ? rawCol : def.col;
  const order = rawOrder === 'asc' || rawOrder === 'desc' ? rawOrder : def.order;
  return { col, order };
}

console.log('\n▪ commission tab');
eq(resolveSort('commission', 'entryDate', 'desc'), { col: 'entryDate', order: 'desc' }, 'valid col+order');
eq(resolveSort('commission', 'grossAmount', 'asc'), { col: 'grossAmount', order: 'asc' }, 'grossAmount asc');
eq(resolveSort('commission', 'notACol', 'asc'), { col: 'entryDate', order: 'asc' }, 'invalid col → default entryDate, order kept');
eq(resolveSort('commission', null, null), { col: 'entryDate', order: 'desc' }, 'null col+order → defaults');
eq(resolveSort('commission', "'; DROP TABLE users; --", 'asc'), { col: 'entryDate', order: 'asc' }, 'SQL injection rejected → default');

console.log('\n▪ cid-risk tab (default asc)');
eq(resolveSort('cid-risk', null, null), { col: 'balanceUsd', order: 'asc' }, 'null → balanceUsd asc default');
eq(resolveSort('cid-risk', 'balanceUsd', 'desc'), { col: 'balanceUsd', order: 'desc' }, 'desc override valid');
eq(resolveSort('cid-risk', 'entryDate', 'asc'), { col: 'balanceUsd', order: 'asc' }, 'cross-tab column rejected');

console.log('\n▪ employees-tasks tab');
eq(resolveSort('employees-tasks', 'dueAt', 'asc'), { col: 'dueAt', order: 'asc' }, 'dueAt asc');
eq(resolveSort('employees-tasks', 'priority', 'desc'), { col: 'priority', order: 'desc' }, 'priority desc');
eq(resolveSort('employees-tasks', 'title', 'ASC'), { col: 'title', order: 'asc' }, 'case-insensitive ASC → default asc order');

console.log('\n▪ case-sensitivity');
eq(resolveSort('commission', 'ENTRYDATE', 'asc'), { col: 'entryDate', order: 'asc' }, 'uppercase col rejected');
eq(resolveSort('commission', 'entrydate', 'asc'), { col: 'entryDate', order: 'asc' }, 'lowercase col rejected');

console.log(`\n→ whitelist-sort.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
