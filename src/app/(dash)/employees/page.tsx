import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { withWorkspaceScope } from '@/lib/ws-scope';
import EmployeesClient from './EmployeesClient';

export const dynamic = 'force-dynamic';

export default async function EmployeesPage() {
  const session = await requireSession();
  // P-B.3 fix: scope Employee reads via extension (membership-validated active ws),
  // replacing the raw-cookie filter that was cookie-spoofable. MASTERMIND → all.
  const [employees, departments] = await withWorkspaceScope(session, () => Promise.all([
    prisma.employee.findMany({
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { accounts: true, loginEmails: true } }, department: { select: { name: true, code: true } } },
    }),
    prisma.department.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, code: true }, orderBy: { code: 'asc' } }),
  ]));
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Employees</h1>
      <p className="muted text-sm mb-6">Nhân sự, role, gán CID/project/dept. MANAGER+ tạo/sửa, ADMIN+ vô hiệu hoá.</p>
      <EmployeesClient initial={employees} departments={departments} canWrite={await hasWsRole(session, 'MANAGER')} canDelete={await hasWsRole(session, 'ADMIN')} />
    </div>
  );
}
