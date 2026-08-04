// Dashboard v1 Phase B · aggregator logic + gate semantics test.
// Pure algorithm mirrors — Prisma-backed integration lives in manual E2E
// (documented in ship report). Covers:
//   - cache key builder (PLAN §0.5 F4)
//   - rate-limit converter to actual rate-limit.ts signature (patch P7)
//   - role coercion (SYSTEM/FOUNDER/LEADER/MEMBER)
//   - email masking (D17 MEMBER)
//   - risk-account picker + sort
//   - alert severity → bucket map (CRITICAL→critical, HIGH→warning, else→info)

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(`${msg}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ─── Cache key builder mirror (F4) ──────────────────────────────────────
function buildCacheKey(ctx) {
  return [
    'dash-v1',
    `u${ctx.userId}`,
    `r${ctx.role}`,
    `w${ctx.workspaceId ?? 0}`,
    `vm${ctx.viewMode}`,
    `tf${ctx.timeframe}`,
    `tp${ctx.tpMode}`,
  ];
}

console.log('\n▶ 1. Cache key contract F4 verbatim shape');
{
  const key = buildCacheKey({
    userId: 42, role: 'FOUNDER', workspaceId: 7, viewMode: 'mine',
    timeframe: '4W', tpMode: 'AGGREGATE_DOMAIN',
  });
  eq(key.length, 7, 'key has 7 segments');
  eq(key[0], 'dash-v1', 'segment 0 = namespace');
  eq(key[1], 'u42', 'segment 1 = user id');
  eq(key[2], 'rFOUNDER', 'segment 2 = role');
  eq(key[3], 'w7', 'segment 3 = workspace');
  eq(key[4], 'vmmine', 'segment 4 = viewmode');
  eq(key[5], 'tf4W', 'segment 5 = timeframe');
  eq(key[6], 'tpAGGREGATE_DOMAIN', 'segment 6 = tp mode');
}

console.log('\n▶ 2. Cache key different users same ws → different keys (P1 rationale)');
{
  const kA = buildCacheKey({ userId: 1, role: 'FOUNDER', workspaceId: 7, viewMode: 'all', timeframe: '4W', tpMode: 'agg' });
  const kB = buildCacheKey({ userId: 2, role: 'FOUNDER', workspaceId: 7, viewMode: 'all', timeframe: '4W', tpMode: 'agg' });
  eq(kA.join('|') === kB.join('|'), false, 'user A ≠ user B key');
}

console.log('\n▶ 3. Cache key role change → different key (MEMBER hides W17)');
{
  const kFounder = buildCacheKey({ userId: 1, role: 'FOUNDER', workspaceId: 7, viewMode: 'all', timeframe: '4W', tpMode: 'agg' });
  const kMember  = buildCacheKey({ userId: 1, role: 'MEMBER',  workspaceId: 7, viewMode: 'all', timeframe: '4W', tpMode: 'agg' });
  eq(kFounder.join('|') === kMember.join('|'), false, 'FOUNDER ≠ MEMBER key');
}

console.log('\n▶ 4. Cache key viewmode change → different (SYSTEM all vs mine vs pool)');
{
  const kAll  = buildCacheKey({ userId: 1, role: 'SYSTEM', workspaceId: 0, viewMode: 'all',  timeframe: '4W', tpMode: 'agg' });
  const kMine = buildCacheKey({ userId: 1, role: 'SYSTEM', workspaceId: 0, viewMode: 'mine', timeframe: '4W', tpMode: 'agg' });
  const kPool = buildCacheKey({ userId: 1, role: 'SYSTEM', workspaceId: 0, viewMode: 'pool', timeframe: '4W', tpMode: 'agg' });
  eq(kAll.join('|') === kMine.join('|'), false, 'all ≠ mine');
  eq(kMine.join('|') === kPool.join('|'), false, 'mine ≠ pool');
}

// ─── Rate limit adapter mirror (P7 · KISS convert) ──────────────────────
// Actual src (sync): rateLimitCheck(key, { windowMs, limit }) → { ok, remaining, resetIn }
// PLAN spec: 60 req/user/IP per 1h
function rateLimitInline() {
  const buckets = new Map();
  return function check(key, { windowMs, limit }) {
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || b.resetAt < now) { b = { count: 0, resetAt: now + windowMs }; buckets.set(key, b); }
    b.count++;
    return { ok: b.count <= limit, remaining: Math.max(0, limit - b.count), resetIn: Math.max(0, b.resetAt - now) };
  };
}

console.log('\n▶ 5. Rate limit · 60/hour window enforced');
{
  const check = rateLimitInline();
  const opts = { windowMs: 3600_000, limit: 60 };
  let lastOk = true;
  for (let i = 0; i < 60; i++) {
    const r = check('user1|ip', opts);
    if (!r.ok) lastOk = false;
  }
  eq(lastOk, true, 'first 60 requests all ok');
  const r61 = check('user1|ip', opts);
  eq(r61.ok, false, 'request 61 rejected');
  ok(`retry-after ${Math.ceil(r61.resetIn / 1000)}s (~1h)`);
}

console.log('\n▶ 6. Rate limit · different (user+ip) key = independent bucket');
{
  const check = rateLimitInline();
  const opts = { windowMs: 3600_000, limit: 60 };
  for (let i = 0; i < 60; i++) check('userA|ip1', opts);
  const otherUser = check('userB|ip1', opts);
  const otherIp = check('userA|ip2', opts);
  eq(otherUser.ok, true, 'userB not affected by userA hitting cap');
  eq(otherIp.ok, true, 'same user different IP not affected');
}

// ─── Role coercion mirror (fetch-data · coerceRole) ─────────────────────
function coerceRole(raw) {
  if (raw === 'SYSTEM' || raw === 'FOUNDER' || raw === 'LEADER' || raw === 'MEMBER') return raw;
  if (raw === 'OWNER') return 'FOUNDER';
  if (raw === 'ADMIN' || raw === 'MANAGER') return 'LEADER';
  return 'MEMBER';
}

console.log('\n▶ 7. Role coercion · legacy → v1');
{
  eq(coerceRole('SYSTEM'), 'SYSTEM', 'SYSTEM passthrough');
  eq(coerceRole('FOUNDER'), 'FOUNDER', 'FOUNDER passthrough');
  eq(coerceRole('LEADER'), 'LEADER', 'LEADER passthrough');
  eq(coerceRole('MEMBER'), 'MEMBER', 'MEMBER passthrough');
  eq(coerceRole('OWNER'), 'FOUNDER', 'legacy OWNER → FOUNDER');
  eq(coerceRole('ADMIN'), 'LEADER', 'legacy ADMIN → LEADER');
  eq(coerceRole('MANAGER'), 'LEADER', 'legacy MANAGER → LEADER');
  eq(coerceRole('MEDIA_BUYER'), 'MEMBER', 'MEDIA_BUYER → MEMBER');
  eq(coerceRole('VIEWER'), 'MEMBER', 'VIEWER → MEMBER');
  eq(coerceRole(null), 'MEMBER', 'null → MEMBER default');
  eq(coerceRole(''), 'MEMBER', 'empty → MEMBER');
}

// ─── Email masking mirror (D17) ─────────────────────────────────────────
function maskEmail(email, role) {
  if (!email) return '';
  if (role !== 'MEMBER') return email;
  const [local, domain] = email.split('@');
  if (!domain) return '••••••';
  const head = local.slice(0, 1);
  const tail = local.slice(-2);
  return `${head}${'*'.repeat(Math.max(3, local.length - 3))}${tail}@${domain}`;
}

console.log('\n▶ 8. Email masking · MEMBER sees mask, others see full');
{
  eq(maskEmail('sales01@gmail.com', 'FOUNDER'), 'sales01@gmail.com', 'FOUNDER sees full');
  eq(maskEmail('sales01@gmail.com', 'LEADER'),  'sales01@gmail.com', 'LEADER sees full');
  eq(maskEmail('sales01@gmail.com', 'SYSTEM'),  'sales01@gmail.com', 'SYSTEM sees full');
  const masked = maskEmail('sales01@gmail.com', 'MEMBER');
  eq(masked.startsWith('s'), true, 'MEMBER: keeps first char');
  eq(masked.endsWith('01@gmail.com'), true, 'MEMBER: keeps last 2 + domain');
  eq(masked.includes('*'), true, 'MEMBER: has stars');
  eq(maskEmail('', 'MEMBER'), '', 'empty → empty');
  eq(maskEmail(null, 'MEMBER'), '', 'null → empty');
  eq(maskEmail('nobody', 'MEMBER'), '••••••', 'no domain → fully hidden');
}

// ─── Alert severity → bucket mirror ─────────────────────────────────────
function alertBucket(sev) {
  if (sev === 'CRITICAL') return 'critical';
  if (sev === 'HIGH') return 'warning';
  return 'info';
}

console.log('\n▶ 9. Alert severity mapping');
{
  eq(alertBucket('CRITICAL'), 'critical', 'CRITICAL → critical');
  eq(alertBucket('HIGH'),     'warning',  'HIGH → warning');
  eq(alertBucket('MEDIUM'),   'info',     'MEDIUM → info');
  eq(alertBucket('LOW'),      'info',     'LOW → info');
  eq(alertBucket('UNKNOWN'),  'info',     'unknown → info');
}

// ─── Risk-account picker mirror ─────────────────────────────────────────
function num(v) { if (v == null) return 0; const n = Number(v); return Number.isFinite(n) ? n : 0; }
function riskAccounts(accs, role) {
  const dangerStatus = new Set(['LIMITED', 'SUSPENDED', 'PAUSED', 'LOW_BAL', 'DEACTIVE']);
  const pick = [];
  for (const a of accs) {
    const status = a.computedStatus || a.status || '';
    const balanceUsd = a.balanceAmountUsd != null ? num(a.balanceAmountUsd) : null;
    const flag = dangerStatus.has(status) || (balanceUsd !== null && balanceUsd < 5 && (status === 'ACTIVE' || status === ''));
    if (!flag) continue;
    pick.push({ cid: a.cid, loginEmail: maskEmail(a.loginEmail, role), status: status || 'UNKNOWN', balanceUsd });
  }
  pick.sort((a, b) => {
    const rank = (r) => (r === 'LIMITED' || r === 'SUSPENDED' ? 1 : r === 'PAUSED' ? 2 : 3);
    const rd = rank(a.status) - rank(b.status);
    if (rd !== 0) return rd;
    return (a.balanceUsd ?? Infinity) - (b.balanceUsd ?? Infinity);
  });
  return pick.slice(0, 8);
}

console.log('\n▶ 10. riskAccounts · filters + sorts (LIMITED/SUSPENDED first, then PAUSED, then low balance)');
{
  const accs = [
    { cid: 'c1', loginEmail: 'a@x.com', status: 'ACTIVE',    balanceAmountUsd: 100 },  // healthy skip
    { cid: 'c2', loginEmail: 'b@x.com', status: 'LIMITED',   balanceAmountUsd: 50 },
    { cid: 'c3', loginEmail: 'c@x.com', status: 'SUSPENDED', balanceAmountUsd: 20 },
    { cid: 'c4', loginEmail: 'd@x.com', status: 'PAUSED',    balanceAmountUsd: 200 },
    { cid: 'c5', loginEmail: 'e@x.com', status: 'ACTIVE',    balanceAmountUsd: 2 },   // low balance
    { cid: 'c6', loginEmail: 'f@x.com', status: 'ACTIVE',    balanceAmountUsd: null }, // no data skip
  ];
  const r = riskAccounts(accs, 'FOUNDER');
  eq(r.length, 4, '4 risky rows');
  // LIMITED+SUSPENDED share rank 1 → tie-break by balance ASC (c3=20 before c2=50).
  eq(r.map((x) => x.cid), ['c3', 'c2', 'c4', 'c5'], 'order = SUSPENDED(20),LIMITED(50),PAUSED(200),low-bal(2)');
}

console.log('\n▶ 11. riskAccounts · MEMBER role masks emails');
{
  const accs = [{ cid: 'c1', loginEmail: 'sales01@gmail.com', status: 'LIMITED', balanceAmountUsd: 10 }];
  const r = riskAccounts(accs, 'MEMBER');
  eq(r[0].loginEmail.startsWith('s'), true, 'MEMBER: masked');
  eq(r[0].loginEmail.includes('sales'), false, 'MEMBER: local not exposed');
  const r2 = riskAccounts(accs, 'FOUNDER');
  eq(r2[0].loginEmail, 'sales01@gmail.com', 'FOUNDER: full email');
}

console.log('\n▶ 12. commissionRowUsd · only USD entries counted, non-USD → 0');
{
  function commissionRowUsd(r) {
    if ((r.currency || '').toUpperCase() === 'USD') return num(r.grossAmount);
    return 0;
  }
  eq(commissionRowUsd({ grossAmount: 100, currency: 'USD' }), 100, 'USD counted');
  eq(commissionRowUsd({ grossAmount: 100, currency: 'EUR' }), 0,   'EUR skipped (no per-row rate column)');
  eq(commissionRowUsd({ grossAmount: 100, currency: null }),  0,   'null currency skipped');
}

console.log('\n▶ 13. gatewayFeeUsd · prefers gatewayFeeUsd, falls back to native for USD entries');
{
  function gatewayFeeUsd(r) {
    if (r.gatewayFeeUsd != null) return num(r.gatewayFeeUsd);
    if ((r.currency || '').toUpperCase() === 'USD' && r.gatewayFee != null) return num(r.gatewayFee);
    return 0;
  }
  eq(gatewayFeeUsd({ gatewayFeeUsd: 5,   gatewayFee: 3, currency: 'USD' }), 5, 'prefers USD column');
  eq(gatewayFeeUsd({ gatewayFeeUsd: null, gatewayFee: 3, currency: 'USD' }), 3, 'fallback native USD');
  eq(gatewayFeeUsd({ gatewayFeeUsd: null, gatewayFee: 3, currency: 'EUR' }), 0, 'non-USD without USD col → 0');
}

console.log('\n▶ 14. expenseRowUsd · prefers amountUsd, falls back to amount for USD entries');
{
  function expenseRowUsd(r) {
    if (r.amountUsd != null) return num(r.amountUsd);
    if ((r.currency || '').toUpperCase() === 'USD') return num(r.amount);
    return 0;
  }
  eq(expenseRowUsd({ amountUsd: 100, amount: 500_000, currency: 'VND' }), 100, 'prefers amountUsd (Wise-frozen)');
  eq(expenseRowUsd({ amountUsd: null, amount: 50,     currency: 'USD' }), 50,  'USD fallback');
  eq(expenseRowUsd({ amountUsd: null, amount: 500_000, currency: 'VND' }), 0,   'no amountUsd + non-USD → 0');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
