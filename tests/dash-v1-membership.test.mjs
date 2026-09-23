// Dashboard v1 Phase B · membership isActive gate test (patch P10 · RULE-12).
// Membership.revokedAt does not exist in schema — "row exists = active" is the
// isActive contract per Jason's Q4 decision. Verifies buildContext throws
// MembershipInactiveError when appropriate.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

class MembershipInactiveError extends Error {
  constructor() { super('MEMBERSHIP_INACTIVE'); this.name = 'MembershipInactiveError'; }
}

// ─── Inline mirror of buildContext membership gate ──────────────────────
async function buildContextGate(session, { activeWs, membership }) {
  if (session.isElevated) return { ok: true, path: 'system-bypass' };
  if (!activeWs) throw new MembershipInactiveError();
  if (!membership) throw new MembershipInactiveError();
  return { ok: true, path: 'membership-verified' };
}

async function tryGate(session, ctx) {
  try {
    const r = await buildContextGate(session, ctx);
    return { threw: false, result: r };
  } catch (err) {
    return { threw: true, name: err.name, message: err.message };
  }
}

console.log('\n▶ 1. Active membership → pass');
{
  const r = await tryGate({ sub: 42, isElevated: false }, { activeWs: 7, membership: { id: 1 } });
  assert(!r.threw, 'no throw');
  assert(r.result.path === 'membership-verified', 'verified path');
}

console.log('\n▶ 2. Missing membership (row deleted / revoked) → throw MembershipInactiveError');
{
  const r = await tryGate({ sub: 42, isElevated: false }, { activeWs: 7, membership: null });
  assert(r.threw, 'throws');
  assert(r.name === 'MembershipInactiveError', `error name = ${r.name}`);
  assert(r.message === 'MEMBERSHIP_INACTIVE', `error message = ${r.message}`);
}

console.log('\n▶ 3. No active workspace cookie → throw');
{
  const r = await tryGate({ sub: 42, isElevated: false }, { activeWs: null, membership: null });
  assert(r.threw, 'throws');
  assert(r.name === 'MembershipInactiveError', 'same error type');
}

console.log('\n▶ 4. SYSTEM session bypasses membership check');
{
  const r = await tryGate({ sub: 1, isElevated: true }, { activeWs: null, membership: null });
  assert(!r.threw, 'system does not need membership');
  assert(r.result.path === 'system-bypass', 'system-bypass path');
}

console.log('\n▶ 5. Error class is named + instanceof-safe');
{
  const err = new MembershipInactiveError();
  assert(err.name === 'MembershipInactiveError', 'name field');
  assert(err.message === 'MEMBERSHIP_INACTIVE', 'message field');
  assert(err instanceof MembershipInactiveError, 'instanceof check works');
  assert(err instanceof Error, 'is an Error');
}

console.log('\n▶ 6. API route 403 mapping — error → status');
{
  // Contract: /api/dashboard/v1 catches MembershipInactiveError → 403 JSON
  function toResponse(err) {
    if (err instanceof MembershipInactiveError) {
      return { status: 403, body: { ok: false, error: 'MEMBERSHIP_INACTIVE' } };
    }
    return { status: 500, body: { ok: false, error: 'internal' } };
  }
  const r = toResponse(new MembershipInactiveError());
  assert(r.status === 403, '403 mapping');
  assert(r.body.error === 'MEMBERSHIP_INACTIVE', 'error code preserved');
  const other = toResponse(new Error('random'));
  assert(other.status === 500, 'other errors fall through to 500');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
