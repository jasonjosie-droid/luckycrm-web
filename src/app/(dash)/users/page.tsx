import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { readWorkspaceCookie } from '@/lib/workspace';
import UsersClient from './UsersClient';

export const dynamic = 'force-dynamic';

export default async function UsersPage() {
  const session = await requireRole('ADMIN');
  // P2.C: users = global identity (no direct workspaceId). Scope via employee's workspace:
  // non-MASTERMIND sees only users linked to an employee in their workspace + workspace members.
  const [empFilter, activeWs] = await Promise.all([visibleEmployeesFilter(session), readWorkspaceCookie()]);
  const usersWhere = session.isMastermind
    ? {}
    : {
        OR: [
          { employee: empFilter },
          { memberships: { some: { workspaceId: activeWs ?? -1 } } },
        ],
      };
  const [users, employees] = await Promise.all([
    prisma.user.findMany({ where: usersWhere, orderBy: { createdAt: 'asc' }, select: { id: true, email: true, name: true, role: true, status: true, lastLoginAt: true, employeeId: true } }),
    prisma.employee.findMany({ where: empFilter, select: { id: true, name: true, email: true } }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Users & Roles</h1>
      <p className="muted text-sm mb-6">OWNER + ADMIN có thể quản lý user. OWNER chỉ tạo/đổi bởi OWNER khác.</p>
      <UsersClient initial={users} employees={employees} sessionRole={session.role} sessionUserId={session.sub} />
    </div>
  );
}
