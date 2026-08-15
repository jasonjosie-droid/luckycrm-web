import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleDepartmentsFilter } from '@/lib/access';
import DepartmentsClient from './DepartmentsClient';

export const dynamic = 'force-dynamic';

export default async function DepartmentsPage() {
  const session = await requireSession();
  const where = await visibleDepartmentsFilter(session);
  const departments = await prisma.department.findMany({
    where,
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { employees: true } } },
  });
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Departments / Bộ phận</h1>
      <p className="muted text-sm mb-6">Nhóm nhân viên cùng vai trò để set quyền chung. Mỗi employee có thể thuộc 1 dept; nếu có, role mặc định lấy từ dept.</p>
      <DepartmentsClient initial={departments} canWrite={await hasWsRole(session, 'LEADER')} />
    </div>
  );
}
