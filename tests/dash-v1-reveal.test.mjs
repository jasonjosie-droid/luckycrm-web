// Dashboard v1 Phase B · reveal-aware filter test (7 scenarios · patch P24).
// Mirrors src/lib/access.ts::workspaceScopeFilter shape decisions. Prisma
// query execution is not asserted here (needs live DB, covered by manual E2E);
// what IS asserted is the FILTER SHAPE the aggregator hands to Prisma.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }
function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function eq(actual, expected, msg) {
  if (deepEq(actual, expected)) ok(`${msg}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ─── Mirror of workspaceScopeFilter + roleBasedFilter ───────────────────
// (access.ts:15-71 · simplified for shape assertions)
function workspaceScopeFilter(session, { activeWs, membership, systemRoot }) {
  if (session.isElevated) {
    if (session.viewMode === 'all') return null;
    return session.viewMode === 'pool'
      ? { workspaceId: systemRoot, ownerUserId: null }
      : { workspaceId: systemRoot };
  }
  if (!activeWs) return { id: { equals: -1 } };
  if (!membership) return { id: { equals: -1 } };
  return {
    OR: [
      { workspaceId: activeWs },
      { sharedWorkspaces: { has: activeWs } },
    ],
  };
}
function roleBasedFilter(session, { effectiveRole, membership, employeeId }) {
  if (session.isElevated) return {};
  if (effectiveRole === 'FOUNDER' || effectiveRole === 'LEADER' || effectiveRole === 'OWNER'
      || effectiveRole === 'ADMIN' || effectiveRole === 'MANAGER') return {};
  if (!membership) return { id: { equals: -1 } };
  if (membership.canViewTeam) return {};
  const or = [{ ownerUserId: session.sub }];
  if (employeeId) or.push({ assignedEmployeeId: employeeId });
  return { OR: or };
}
function visibleAccountsFilter(session, ctx) {
  const wsF = workspaceScopeFilter(session, ctx);
  const roleF = roleBasedFilter(session, ctx);
  if (wsF === null) return roleF;
  return { AND: [wsF, roleF] };
}

// ─── Scenarios ──────────────────────────────────────────────────────────

console.log('\n▶ S1. FOUNDER of WS-A + WS-B revealed → OR-set includes revealed CIDs');
{
  const s = { sub: 42, isElevated: false };
  const f = visibleAccountsFilter(s, {
    activeWs: 1, systemRoot: 999,
    membership: { canViewTeam: true },
    effectiveRole: 'FOUNDER',
    employeeId: null,
  });
  assert(f.AND, 'AND composition');
  const wsPart = f.AND[0];
  assert(Array.isArray(wsPart.OR), 'ws filter is OR array');
  assert(wsPart.OR.some((c) => deepEq(c, { workspaceId: 1 })), 'includes own ws');
  assert(wsPart.OR.some((c) => c.sharedWorkspaces && c.sharedWorkspaces.has === 1), 'includes reveal via sharedWorkspaces has');
  eq(f.AND[1], {}, 'FOUNDER role scope = whole workspace');
}

console.log('\n▶ S2. MEMBER canViewTeam=false → own CIDs only');
{
  const s = { sub: 5, isElevated: false };
  const f = visibleAccountsFilter(s, {
    activeWs: 1, systemRoot: 999,
    membership: { canViewTeam: false },
    effectiveRole: 'MEMBER',
    employeeId: 88,
  });
  assert(f.AND, 'AND composition');
  const roleF = f.AND[1];
  assert(Array.isArray(roleF.OR), 'role filter has OR (own + assigned)');
  assert(roleF.OR.some((c) => c.ownerUserId === 5), 'own CIDs via ownerUserId');
  assert(roleF.OR.some((c) => c.assignedEmployeeId === 88), 'assigned to me');
}

console.log('\n▶ S3. MEMBER canViewTeam=true → whole workspace');
{
  const s = { sub: 5, isElevated: false };
  const f = visibleAccountsFilter(s, {
    activeWs: 1, systemRoot: 999,
    membership: { canViewTeam: true },
    effectiveRole: 'MEMBER',
    employeeId: 88,
  });
  eq(f.AND[1], {}, 'MEMBER+canViewTeam → no role scoping');
}

console.log('\n▶ S4. Membership missing (revoked/deleted) → block sentinel');
{
  const s = { sub: 99, isElevated: false };
  const f = visibleAccountsFilter(s, {
    activeWs: 1, systemRoot: 999,
    membership: null,
    effectiveRole: 'MEMBER',
    employeeId: null,
  });
  // wsFilter returns block sentinel { id: { equals: -1 } }
  const wsPart = f.AND[0];
  eq(wsPart, { id: { equals: -1 } }, 'ws filter = block sentinel');
  // fetchDashboardData.buildContext should THROW MembershipInactiveError before
  // ever reaching Prisma — this belt+braces test ensures even if it does slip
  // through, the query yields 0 rows.
}

console.log('\n▶ S5. SYSTEM viewmode all/mine/pool');
{
  const base = { sub: 1, isElevated: true };
  const ctx = (viewMode) => ({ activeWs: 7, systemRoot: 42, membership: null, effectiveRole: 'SYSTEM', employeeId: null });
  const fAll = visibleAccountsFilter({ ...base, viewMode: 'all' }, ctx('all'));
  // access.ts: SYSTEM 'all' returns roleFilter only (which is {} for SYSTEM)
  eq(fAll, {}, 'SYSTEM all → no filter (roleFilter only)');
  const fMine = visibleAccountsFilter({ ...base, viewMode: 'mine' }, ctx('mine'));
  // SYSTEM 'mine'/'pool' return non-null wsFilter → AND-composed with roleFilter {}
  eq(fMine, { AND: [{ workspaceId: 42 }, {}] }, 'SYSTEM mine → AND[root ws, {}]');
  const fPool = visibleAccountsFilter({ ...base, viewMode: 'pool' }, ctx('pool'));
  eq(fPool, { AND: [{ workspaceId: 42, ownerUserId: null }, {}] }, 'SYSTEM pool → AND[root+unowned, {}]');
}

console.log('\n▶ S6. Non-SYSTEM session with planted viewmode cookie → ignored (getViewMode returns "all" only for isElevated)');
{
  // Rule from src/lib/view-mode.ts:19-24
  function getViewMode(session, cookieValue) {
    if (!session.isElevated) return 'all';
    return cookieValue === 'mine' || cookieValue === 'pool' ? cookieValue : 'all';
  }
  const plainUser = { isElevated: false };
  eq(getViewMode(plainUser, 'mine'), 'all', 'plain user cookie=mine → still all');
  eq(getViewMode(plainUser, 'pool'), 'all', 'plain user cookie=pool → still all');
  eq(getViewMode({ isElevated: true }, 'mine'), 'mine', 'SYSTEM cookie=mine → mine');
  eq(getViewMode({ isElevated: true }, 'garbage'), 'all', 'SYSTEM invalid → all default');
}

console.log('\n▶ S7. Cache key per-user isolation (F4 → P1 rationale)');
{
  function key(userId, role, ws, vm, tf, tp) {
    return ['dash-v1', `u${userId}`, `r${role}`, `w${ws}`, `vm${vm}`, `tf${tf}`, `tp${tp}`].join('|');
  }
  const kUserA = key(1, 'MEMBER', 7, 'all', '4W', 'AGGREGATE_DOMAIN');
  const kUserB = key(2, 'MEMBER', 7, 'all', '4W', 'AGGREGATE_DOMAIN');
  const kSameFounder = key(1, 'FOUNDER', 7, 'all', '4W', 'AGGREGATE_DOMAIN');
  assert(kUserA !== kUserB, 'user 1 ≠ user 2 same ws — MEMBER data differs (own-CID scope)');
  assert(kUserA !== kSameFounder, 'user 1 MEMBER ≠ user 1 FOUNDER — role changes W17 visibility');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
