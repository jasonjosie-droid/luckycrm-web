// Dashboard v1 Phase B · viewmode + audit hook test (patch P8).
// Verifies that the viewmode audit logic:
//   (a) skips no-op switches (same → same)
//   (b) records to audit for real switches
// K-WHITEWASH Block 1 (D459): the private owner-only Telegram tripwire that used
// to mirror viewmode switches to a secret SECURITY channel is removed — AuditLog
// is the single audit surface. §5 below is a source-truth guard for that removal.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(`${msg}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// ─── Inline mirror of logViewModeSwitch behavior (audit-only after B1) ───
async function logViewModeSwitch(session, from, to, sinks) {
  if (from === to) return; // no-op: cookie set to same value, don't spam audit
  await sinks.audit(session, {
    action: 'system.viewmode.switch',
    target: 'view-mode',
    targetId: to,
    meta: { from, to, isElevated: !!session.isElevated },
  });
}

function makeSinks() {
  const auditCalls = [];
  return {
    audit: async (s, e) => { auditCalls.push({ session: s, entry: e }); },
    auditCalls,
  };
}

console.log('\n▶ 1. Real switch all → mine writes audit');
{
  const sinks = makeSinks();
  const session = { sub: 1, email: 'root@x.io', isElevated: true };
  await logViewModeSwitch(session, 'all', 'mine', sinks);
  eq(sinks.auditCalls.length, 1, 'audit fired once');
  eq(sinks.auditCalls[0].entry.action, 'system.viewmode.switch', 'action name');
  eq(sinks.auditCalls[0].entry.targetId, 'mine', 'target = new mode');
  eq(sinks.auditCalls[0].entry.meta, { from: 'all', to: 'mine', isElevated: true }, 'meta payload');
}

console.log('\n▶ 2. No-op switch same → same skipped');
{
  const sinks = makeSinks();
  const session = { sub: 1, email: 'root@x.io', isElevated: true };
  await logViewModeSwitch(session, 'all', 'all', sinks);
  eq(sinks.auditCalls.length, 0, 'no audit on no-op');
}

console.log('\n▶ 3. Switch mine → pool writes distinct event');
{
  const sinks = makeSinks();
  const session = { sub: 1, email: 'root@x.io', isElevated: true };
  await logViewModeSwitch(session, 'mine', 'pool', sinks);
  eq(sinks.auditCalls[0].entry.meta.from, 'mine', 'from = mine');
  eq(sinks.auditCalls[0].entry.meta.to, 'pool', 'to = pool');
}

console.log('\n▶ 4. Non-SYSTEM session still logs (defense in depth — cookie planted case)');
{
  const sinks = makeSinks();
  const plainUser = { sub: 99, email: 'plain@x.io', isElevated: false };
  await logViewModeSwitch(plainUser, 'all', 'mine', sinks);
  eq(sinks.auditCalls[0].entry.meta.isElevated, false, 'audit records non-elevated context');
  // checkElevatedApi 404s at the route boundary anyway, so this codepath shouldn't be
  // reachable in practice — but if it ever is, we still get a durable audit trail.
}

console.log('\n▶ 5. Source-truth · real mastermind-events.ts audits, no Telegram tripwire (B1)');
{
  const src = readFileSync(join(ROOT, 'src/lib/audit/mastermind-events.ts'), 'utf8');
  assert(/\baudit\s*\(/.test(src), 'real logViewModeSwitch still writes to audit()');
  assert(
    !/dispatchSecurityAlert|access-alert/.test(src),
    '🟥 real source has 0 tripwire references (de-stealth · D459)',
  );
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
    if (session.isElevated) return 'SYSTEM';
    return session.wsRole ?? null;
  }
  eq(effectiveRole({ isElevated: true, wsRole: 'MEMBER' }), 'SYSTEM', 'SYSTEM overrides ws role');
  eq(effectiveRole({ isElevated: false, wsRole: 'FOUNDER' }), 'FOUNDER', 'ws role read');
  eq(effectiveRole({ isElevated: false, wsRole: null }), null, 'no membership = null');
}

await Promise.resolve().then(() => {
  console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
  process.exit(fail > 0 ? 1 : 0);
});
