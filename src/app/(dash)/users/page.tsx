import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import UsersClient from './UsersClient';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const session = await requireRole('FOUNDER');
  // go-live-3f X1c: users = global identity. Scope via Employee 1:N (active ws) + Membership.
  // HF-WS-SOURCE (D110b): nguồn duy nhất, lọc system-root cho non-SYSTEM.
  const [empFilter, effectiveWs] = await Promise.all([visibleEmployeesFilter(session), resolveEffectiveWorkspaceId(session)]);
  const activeWs = effectiveWs.wsId;
  // D464 (Block 2a): EVERY session — incl. elevated — sees only users tied to its
  // OWN workspace (via Employee/Membership); no cross-tenant all-users list.
  const usersWhere = {
    OR: [
      { employees: { some: empFilter } },
      { memberships: { some: { workspaceId: activeWs ?? -1 } } },
    ],
  };
  const [rawUsers, employees] = await Promise.all([
    prisma.user.findMany({
      where: usersWhere,
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, email: true, name: true, role: true, status: true, lastLoginAt: true,
        // Employee linked to this User for the ACTIVE workspace only (1 per ws max).
        employees: activeWs
          ? { where: { workspaceId: activeWs }, select: { id: true }, take: 1 }
          : { select: { id: true }, take: 0 },
      },
    }),
    prisma.employee.findMany({ where: empFilter, select: { id: true, name: true, email: true } }),
  ]);
  const users = rawUsers.map((u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, status: u.status,
    lastLoginAt: u.lastLoginAt,
    employeeId: u.employees[0]?.id ?? null,
  }));
  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Users & Roles</h1>
      <p className="muted text-sm mb-6">FOUNDER quản lý user. Chỉ FOUNDER tạo/đổi được vai FOUNDER khác.</p>
      <UsersClient initial={users} employees={employees} sessionRole={session.role} sessionUserId={session.sub} />
    </div>
  );
}
