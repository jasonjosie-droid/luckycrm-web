import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { readWorkspaceCookie } from '@/lib/workspace';
import EmployeesClient from './EmployeesClient';

export const dynamic = 'force-dynamic';

export default async function EmployeesPage() {
  const session = await requireSession();
  // P2.b.3 hotfix: Employee.workspaceId nullable (backfill defer P2.c).
  // MASTERMIND bypass. Non-MASTERMIND filter workspaceId = active OR NULL
  // (NULL = legacy pre-P2 rows, shown to workspace 1 = MASTERMIND_ROOT context).
  const activeWs = await readWorkspaceCookie();
  const employeeFilter = session.isMastermind
    ? {}
    : (activeWs ? { workspaceId: activeWs } : { id: -1 });

  const [employees, departments] = await Promise.all([
    prisma.employee.findMany({
      where: employeeFilter,
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { accounts: true, loginEmails: true } }, department: { select: { name: true, code: true } } },
    }),
    prisma.department.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, code: true }, orderBy: { code: 'asc' } }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Employees</h1>
      <p className="muted text-sm mb-6">Nhân sự, role, gán CID/project/dept. MANAGER+ tạo/sửa, ADMIN+ vô hiệu hoá.</p>
      <EmployeesClient initial={employees} departments={departments} canWrite={await hasWsRole(session, 'MANAGER')} canDelete={await hasWsRole(session, 'ADMIN')} />
    </div>
  );
}
