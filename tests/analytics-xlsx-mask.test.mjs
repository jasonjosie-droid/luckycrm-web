// Analytics Hub · Phase A · XLSX role-based column mask sanity.
// Full generator wiring lands Phase B. Phase A locks the mask table +
// role-class coercion so Phase B can't silently drop the mask contract.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(msg);
  else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('\n▶ analytics-xlsx role mask sanity');

// JS mirror of EXPORT_COLUMN_MASK from src/lib/analytics/xlsx-export.ts.
const MASK = {
  MEMBER: ['loginEmail', 'paymentMethodLast4', 'hiddenLimitAmount'],
  LEADER: ['hiddenLimitAmount'],
  ADMIN: [],
  SYSTEM: [],
};

function maskRow(row, roleClass) {
  const drop = MASK[roleClass] ?? MASK.MEMBER;
  if (!drop.length) return { ...row };
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (drop.includes(k)) continue;
    out[k] = v;
  }
  return out;
}

function roleClassFromDb(role, isElevated) {
  if (isElevated || role === 'SYSTEM') return 'SYSTEM';
  if (role === 'FOUNDER' || role === 'OWNER') return 'ADMIN';
  if (role === 'ADMIN' || role === 'LEADER' || role === 'MANAGER') return 'LEADER';
  return 'MEMBER';
}

const row = {
  cid: '1234567890',
  loginEmail: 'ops@luckycrm.net',
  balanceUsd: 42,
  paymentMethodLast4: '4242',
  hiddenLimitAmount: 5000,
};

console.log('\n▪ MEMBER mask drops loginEmail + paymentMethodLast4 + hiddenLimitAmount');
{
  const masked = maskRow(row, 'MEMBER');
  eq(masked.loginEmail, undefined, 'MEMBER loginEmail dropped');
  eq(masked.paymentMethodLast4, undefined, 'MEMBER paymentMethodLast4 dropped');
  eq(masked.hiddenLimitAmount, undefined, 'MEMBER hiddenLimitAmount dropped');
  eq(masked.balanceUsd, 42, 'MEMBER balanceUsd kept');
  eq(masked.cid, '1234567890', 'MEMBER cid kept');
}

console.log('\n▪ LEADER mask drops hiddenLimitAmount only');
{
  const masked = maskRow(row, 'LEADER');
  eq(masked.loginEmail, 'ops@luckycrm.net', 'LEADER loginEmail kept');
  eq(masked.paymentMethodLast4, '4242', 'LEADER paymentMethodLast4 kept');
  eq(masked.hiddenLimitAmount, undefined, 'LEADER hiddenLimitAmount dropped');
}

console.log('\n▪ ADMIN/SYSTEM = full sheet');
{
  const adminMasked = maskRow(row, 'ADMIN');
  eq(Object.keys(adminMasked).sort(), ['balanceUsd','cid','hiddenLimitAmount','loginEmail','paymentMethodLast4'], 'ADMIN sees all 5 keys');
  const sysMasked = maskRow(row, 'SYSTEM');
  eq(Object.keys(sysMasked).sort(), ['balanceUsd','cid','hiddenLimitAmount','loginEmail','paymentMethodLast4'], 'SYSTEM sees all 5 keys');
}

console.log('\n▪ role-class coercion');
eq(roleClassFromDb('MEMBER', false), 'MEMBER', 'MEMBER → MEMBER');
eq(roleClassFromDb('LEADER', false), 'LEADER', 'LEADER → LEADER');
eq(roleClassFromDb('MANAGER', false), 'LEADER', 'MANAGER (legacy) → LEADER');
eq(roleClassFromDb('ADMIN', false), 'LEADER', 'ADMIN (legacy) → LEADER');
eq(roleClassFromDb('OWNER', false), 'ADMIN', 'OWNER → ADMIN');
eq(roleClassFromDb('FOUNDER', false), 'ADMIN', 'FOUNDER → ADMIN');
eq(roleClassFromDb('SYSTEM', false), 'SYSTEM', 'SYSTEM role → SYSTEM');
eq(roleClassFromDb('MEMBER', true), 'SYSTEM', 'isElevated elevation overrides role');
eq(roleClassFromDb('bogus', false), 'MEMBER', 'unknown role → MEMBER (most restrictive)');

console.log(`\n→ xlsx-mask.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
