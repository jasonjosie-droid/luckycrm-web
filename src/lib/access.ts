import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import type { Session } from './auth';
import { hasAtLeast } from './auth';
import { readWorkspaceCookie } from './workspace';

// P2 (2026-08-02): Adds workspace-scoped isolation on top of role-based filtering.
// MASTERMIND bypass: sees all workspaces. Everyone else scoped to their active
// workspace (from cookie, verified via membership).
async function workspaceScopeFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput | null> {
  if (session.isMastermind) return null; // no ws filter for MASTERMIND
  const activeWs = await readWorkspaceCookie();
  if (!activeWs) return { id: { equals: -1 } }; // no active ws = block all
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true, role: true, canViewTeam: true },
  });
  if (!membership) return { id: { equals: -1 } };
  return { workspaceId: activeWs };
}

async function roleBasedFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
  // Legacy role filter — kept for backward compat with hasAtLeast('ADMIN') calls.
  // FOUNDER/LEADER (new) map to ADMIN rank, MEMBER maps to MEDIA_BUYER — see auth.ts.
  if (hasAtLeast(session.role, 'ADMIN')) return {};
  if (session.role === 'MANAGER') {
    if (!session.employeeId) return { id: { equals: -1 } };
    const projects = await prisma.project.findMany({ where: { ownerEmployeeId: session.employeeId }, select: { id: true } });
    return { OR: [{ projectId: { in: projects.map((p) => p.id) } }, { assignedEmployeeId: session.employeeId }] };
  }
  if (session.role === 'MEDIA_BUYER') {
    if (!session.employeeId) return { id: { equals: -1 } };
    return { assignedEmployeeId: session.employeeId };
  }
  return {};
}

export async function visibleAccountsFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
  const [wsFilter, roleFilter] = await Promise.all([
    workspaceScopeFilter(session),
    roleBasedFilter(session),
  ]);
  if (wsFilter === null) return roleFilter; // MASTERMIND: role only
  // Combine wsFilter AND roleFilter. If role returns block sentinel, keep it.
  return { AND: [wsFilter, roleFilter] };
}

export async function visibleCidList(session: Session): Promise<string[] | null> {
  const where = await visibleAccountsFilter(session);
  if (Object.keys(where).length === 0) return null;
  const list = await prisma.googleAdsAccount.findMany({ where, select: { cid: true } });
  return list.map((a) => a.cid);
}

// P2.C (2026-08-03): Employee/Project workspace filters. MASTERMIND bypass = {}.
// Non-MASTERMIND: scope by active workspace cookie. No active ws → { id: -1 } sentinel.
export async function visibleEmployeesFilter(session: Session): Promise<Prisma.EmployeeWhereInput> {
  if (session.isMastermind) return {};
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
  if (session.isMastermind) return {};
  const activeWs = await readWorkspaceCookie();
  if (!activeWs) return { id: { equals: -1 } };
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: activeWs } },
    select: { id: true },
  });
  if (!membership) return { id: { equals: -1 } };
  return { workspaceId: activeWs };
}
