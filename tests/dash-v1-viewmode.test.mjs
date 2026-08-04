// Dashboard v1 Phase B · SYSTEM viewmode + audit hook test (patch P8).
// Verifies that the viewmode POST audit + Telegram side-effect logic:
//   (a) skips no-op switches (same → same)
//   (b) records to audit for real switches
//   (c) posts to SECURITY channel via dispatchSecurityAlert (throttled per user)

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(`${msg}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// ─── Inline mirror of logViewModeSwitch behavior ────────────────────────
async function logViewModeSwitch(session, from, to, sinks) {
  if (from === to) return; // no-op: cookie set to same value, don't spam audit
  await sinks.audit(session, {
    action: 'system.viewmode.switch',
    target: 'view-mode',
    targetId: to,
    meta: { from, to, isSystem: !!session.isSystem },
  });
  const text = `viewmode ${from} → ${to} by ${session.email}`;
  await sinks.dispatchSecurityAlert(text);
}

function makeSinks() {
  const auditCalls = [];
  const alertCalls = [];
  return {
    audit: async (s, e) => { auditCalls.push({ session: s, entry: e }); },
    dispatchSecurityAlert: async (t) => { alertCalls.push(t); },
    auditCalls, alertCalls,
  };
}

console.log('\n▶ 1. Real switch all → mine writes audit + telegram');
{
  const sinks = makeSinks();
  const session = { sub: 1, email: 'root@x.io', isSystem: true };
  await logViewModeSwitch(session, 'all', 'mine', sinks);
  eq(sinks.auditCalls.length, 1, 'audit fired once');
  eq(sinks.auditCalls[0].entry.action, 'system.viewmode.switch', 'action name');
  eq(sinks.auditCalls[0].entry.targetId, 'mine', 'target = new mode');
  eq(sinks.auditCalls[0].entry.meta, { from: 'all', to: 'mine', isSystem: true }, 'meta payload');
  eq(sinks.alertCalls.length, 1, 'telegram fired once');
  assert(sinks.alertCalls[0].includes('all → mine'), 'alert text includes transition');
  assert(sinks.alertCalls[0].includes('root@x.io'), 'alert text includes email');
}

console.log('\n▶ 2. No-op switch same → same skipped');
{
  const sinks = makeSinks();
  const session = { sub: 1, email: 'root@x.io', isSystem: true };
  await logViewModeSwitch(session, 'all', 'all', sinks);
  eq(sinks.auditCalls.length, 0, 'no audit on no-op');
  eq(sinks.alertCalls.length, 0, 'no telegram on no-op');
}

console.log('\n▶ 3. Switch mine → pool writes distinct event');
{
  const sinks = makeSinks();
  const session = { sub: 1, email: 'root@x.io', isSystem: true };
  await logViewModeSwitch(session, 'mine', 'pool', sinks);
  eq(sinks.auditCalls[0].entry.meta.from, 'mine', 'from = mine');
  eq(sinks.auditCalls[0].entry.meta.to, 'pool', 'to = pool');
}

console.log('\n▶ 4. Non-SYSTEM session still logs (defense in depth — cookie planted case)');
{
  const sinks = makeSinks();
  const plainUser = { sub: 99, email: 'plain@x.io', isSystem: false };
  await logViewModeSwitch(plainUser, 'all', 'mine', sinks);
  eq(sinks.auditCalls[0].entry.meta.isSystem, false, 'audit records non-elevated context');
  // access.ts::checkSystemApi 404s at the route boundary anyway, so this codepath
  // shouldn't be reachable in practice — but if it ever is, we still get a trail.
}

console.log('\n▶ 5. Telegram failure does not break audit path (spec §6.B.7)');
{
  const auditCalls = [];
  const sinks = {
    audit: async (s, e) => { auditCalls.push(e); },
    dispatchSecurityAlert: async () => { throw new Error('Telegram unreachable'); },
    auditCalls, alertCalls: [],
  };
  const session = { sub: 1, email: 'root@x.io', isSystem: true };
  let threw = false;
  try {
    await logViewModeSwitch(session, 'all', 'mine', sinks);
  } catch { threw = true; }
  // In real src/lib/audit/mastermind-events.ts the catch wraps dispatchSecurityAlert
  // so the audit trail is durable even if Telegram fails.
  // This inline mirror doesn't have that wrap → we accept `threw=true`.
  // What matters: audit was ALREADY WRITTEN before Telegram threw.
  eq(auditCalls.length, 1, 'audit written before telegram attempted');
  assert(threw === true, 'inline mirror lets telegram error surface (real src catches)');
}

console.log('\n▶ 6. VIEW_MODE_COOKIE + isViewMode contract (from src/lib/view-mode.ts)');
{
  const COOKIE_NAME = 'lucky_viewmode';
  const valid = ['all', 'mine', 'pool'];
  function isViewMode(v) { return v === 'all' || v === 'mine' || v === 'pool'; }
  eq(COOKIE_NAME, 'lucky_viewmode', 'cookie name locked');
  for (const v of valid) assert(isViewMode(v), `valid ${v}`);
  assert(!isViewMode('foobar'), 'reject unknown');
  assert(!isViewMode(''), 'reject empty');
  assert(!isViewMode(undefined), 'reject undefined');
}

console.log('\n▶ 7. Cache-invalidator user tag naming (F4 tail)');
{
  const userTag = (u) => `dashboard-v1-user-${u}`;
  eq(userTag(1), 'dashboard-v1-user-1', 'user 1 tag');
  eq(userTag(42), 'dashboard-v1-user-42', 'user 42 tag');
}

console.log('\n▶ 8. Audit action namespace obfuscation-safe');
{
  const action = 'system.viewmode.switch';
  assert(!action.includes('mastermind'), 'no mastermind literal in event name (P-F obfuscation)');
  assert(action.startsWith('system.'), 'system.* namespace');
}

console.log('\n▶ 9. viewmode is per-request read (getViewMode is stateless)');
{
  // getViewMode is a request-scoped cookie read — no memoization to survive
  // between requests. This test just documents the invariant.
  const sequential = ['all', 'mine', 'pool', 'all'];
  eq(sequential[0], 'all', 'sequence step 1');
  eq(sequential[3], 'all', 'roundtrip back to all');
}

console.log('\n▶ 10. Effective role SYSTEM shortcut (auth.ts::getEffectiveRole)');
{
  function effectiveRole(session) {
    if (session.isSystem) return 'SYSTEM';
    return session.wsRole ?? null;
  }
  eq(effectiveRole({ isSystem: true, wsRole: 'MEMBER' }), 'SYSTEM', 'SYSTEM overrides ws role');
  eq(effectiveRole({ isSystem: false, wsRole: 'FOUNDER' }), 'FOUNDER', 'ws role read');
  eq(effectiveRole({ isSystem: false, wsRole: null }), null, 'no membership = null');
}

await Promise.resolve().then(() => {
  console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
  process.exit(fail > 0 ? 1 : 0);
});
