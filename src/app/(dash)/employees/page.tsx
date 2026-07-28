import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast } from '@/lib/auth';
import EmployeesClient from './EmployeesClient';

export const dynamic = 'force-dynamic';

export default async function EmployeesPage() {
  const session = await requireSession();
  const [employees, departments] = await Promise.all([
    prisma.employee.findMany({
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { accounts: true, loginEmails: true } }, department: { select: { name: true, code: true } } },
    }),
    prisma.department.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, code: true }, orderBy: { code: 'asc' } }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Employees</h1>
      <p className="muted text-sm mb-6">Nhân sự, role, gán CID/project/dept. MANAGER+ tạo/sửa, ADMIN+ vô hiệu hoá.</p>
      <EmployeesClient initial={employees} departments={departments} canWrite={hasAtLeast(session.role, 'MANAGER')} canDelete={hasAtLeast(session.role, 'ADMIN')} />
    </div>
  );
}
