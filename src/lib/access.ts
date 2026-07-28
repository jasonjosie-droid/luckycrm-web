import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import type { Session } from './auth';
import { hasAtLeast } from './auth';

export async function visibleAccountsFilter(session: Session): Promise<Prisma.GoogleAdsAccountWhereInput> {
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

export async function visibleCidList(session: Session): Promise<string[] | null> {
  const where = await visibleAccountsFilter(session);
  if (Object.keys(where).length === 0) return null;
  const list = await prisma.googleAdsAccount.findMany({ where, select: { cid: true } });
  return list.map((a) => a.cid);
}
