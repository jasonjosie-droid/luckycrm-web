import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import type { Session } from './auth';
import { hasAtLeast, getEffectiveRole } from './auth';
import { readWorkspaceCookie } from './workspace';
import { getViewMode } from './view-mode';
import { getSystemRootWorkspaceId } from './lpp-auth';
import { getActiveEmployeeId } from './employee-context';

// P2 (2026-08-02): Adds workspace-scoped isolation on top of role-based filtering.
// SYSTEM bypass: sees all workspaces. Everyone else scoped to their active
// workspace (from cookie, verified via membership).
// P-D.2: an elevated session honors its data lens — 'all' → no ws filter; 'mine' →
// root workspace; 'pool' → root workspace, owner-less (unclaimed) rows only.
async function workspaceScopeFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput | null> {
  if (session.isSystem) {
    const view = await getViewMode(session);
    if (view === 'all') return null; // no ws filter — cross-workspace
    const root = await getSystemRootWorkspaceId();
    return view === 'pool' ? { workspaceId: root, ownerUserId: null } : { workspaceId: root };
  }
  const activeWs = await readWorkspaceCookie();
  if (!activeWs) return { id: { equals: -1 } }; // no active ws = block all
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true, role: true, canViewTeam: true },
  });
  if (!membership) return { id: { equals: -1 } };
  // Phase A (2026-08-03) — reveal-set OR primary ownership. Row is visible
  // when it lives in the active ws (P2 workspaceId flow) OR has been revealed
  // to it via LPP close-book (sharedWorkspaces contains activeWs). Composed
  // AND roleBasedFilter downstream, so role-scope still gates final visibility.
  return {
    OR: [
      { workspaceId: activeWs },
      { sharedWorkspaces: { has: activeWs } },
    ],
  };
}

// P-R3 (2026-08-02): role scope based on EFFECTIVE workspace role (Membership.role
// of active ws), NOT global User.role. Fixes R3 (canViewTeam now enforced) + R4
// (MEMBER no longer sees whole workspace). Decisions R-D1/R-D2/R-D3.
//   FOUNDER / LEADER → whole workspace.
//   MEMBER canViewTeam=true  → whole workspace (read-only; writes still role-gated).
//   MEMBER canViewTeam=false → own data only: ownerUserId = self OR assigned to self.
async function roleBasedFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
  if (session.isSystem) return {};
  const { wsId, wsRole } = await getEffectiveRole(session);
  if (wsRole && hasAtLeast(wsRole, 'LEADER')) return {};
  if (!wsId) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: wsId } },
    select: { canViewTeam: true },
  });
  if (membership?.canViewTeam) return {};
  const or: Prisma.GoogleAdsAccountWhereInput[] = [{ ownerUserId: session.sub }];
  const empId = await getActiveEmployeeId(session);
  if (empId) or.push({ assignedEmployeeId: empId });
  return { OR: or };
}

export async function visibleAccountsFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
  const [wsFilter, roleFilter] = await Promise.all([
    workspaceScopeFilter(session),
    roleBasedFilter(session),
  ]);
  if (wsFilter === null) return roleFilter; // SYSTEM: role only
  // Combine wsFilter AND roleFilter. If role returns block sentinel, keep it.
  return { AND: [wsFilter, roleFilter] };
}

export async function visibleCidList(session: Session): Promise<string[] | null> {
  const where = await visibleAccountsFilter(session);
  if (Object.keys(where).length === 0) return null;
  const list = await prisma.googleAdsAccount.findMany({ where, select: { cid: true } });
  return list.map((a) => a.cid);
}

// P-C (2026-08-02): IDOR / CID-enumeration guard. True only if `cid` is visible to
// the session under full visibility rules (workspace membership + role + ownership).
// Use before any findUnique/update/analyze keyed by a caller-supplied cid.
// Replaces raw-cookie checks that trusted an unvalidated workspace cookie.
export async function isCidVisible(session: Session, cid: string): Promise<boolean> {
  const filter = await visibleAccountsFilter(session);
  const acc = await prisma.googleAdsAccount.findFirst({ where: { AND: [{ cid }, filter] }, select: { id: true } });
  return !!acc;
}

// P2.C (2026-08-03): Employee/Project workspace filters. SYSTEM bypass = {}.
// Non-SYSTEM: scope by active workspace cookie. No active ws → { id: -1 } sentinel.
export async function visibleEmployeesFilter(session: Session): Promise<Prisma.EmployeeWhereInput> {
  if (session.isSystem) {
    const view = await getViewMode(session);
    return view === 'all' ? {} : { workspaceId: await getSystemRootWorkspaceId() };
  }
  const activeWs = await readWorkspaceCookie();
  if (!activeWs) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true },
  });
  if (!membership) return { id: { equals: -1 } };
  return { workspaceId: activeWs };
}

export async function visibleProjectsFilter(session: Session): Promise<Prisma.ProjectWhereInput> {
  if (session.isSystem) {
    const view = await getViewMode(session);
    return view === 'all' ? {} : { workspaceId: await getSystemRootWorkspaceId() };
  }
  const activeWs = await readWorkspaceCookie();
  if (!activeWs) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true },
  });
  if (!membership) return { id: { equals: -1 } };
  return { workspaceId: activeWs };
}

// go-live-3f X1b (2026-08-03): Department scoped per-workspace.
export async function visibleDepartmentsFilter(session: Session): Promise<Prisma.DepartmentWhereInput> {
  if (session.isSystem) {
    const view = await getViewMode(session);
    return view === 'all' ? {} : { workspaceId: await getSystemRootWorkspaceId() };
  }
  const activeWs = await readWorkspaceCookie();
  if (!activeWs) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true },
  });
  if (!membership) return { id: { equals: -1 } };
  return { workspaceId: activeWs };
}
