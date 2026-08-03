import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { serialize } from '@/lib/prisma-serialized';
import EmployeesClient from './EmployeesClient';

export const dynamic = 'force-dynamic';

export default async function EmployeesPage() {
  const session = await requireSession();
  // P-B.3 fix: explicit workspace filter (membership-validated, no ALS dependency).
  // SYSTEM (undefined) → all. Replaces the old cookie-spoofable raw-cookie filter.
  const ws = await scopeWorkspaceId(session);
  const [employees, departments] = await Promise.all([
    prisma.employee.findMany({
      where: ws === undefined ? {} : { workspaceId: ws },
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { accounts: true, loginEmails: true } }, department: { select: { name: true, code: true } } },
    }),
    prisma.department.findMany({
      where: { status: 'ACTIVE', ...(ws === undefined ? {} : { workspaceId: ws }) },
      select: { id: true, name: true, code: true },
      orderBy: { code: 'asc' },
    }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Employees</h1>
      <p className="muted text-sm mb-6">Nhân sự, role, gán CID/project/dept. MANAGER+ tạo/sửa, ADMIN+ vô hiệu hoá.</p>
      <EmployeesClient initial={serialize(employees)} departments={departments} canWrite={await hasWsRole(session, 'MANAGER')} canDelete={await hasWsRole(session, 'ADMIN')} />
    </div>
  );
}
