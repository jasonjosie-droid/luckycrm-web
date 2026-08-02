import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import PermissionsClient from './PermissionsClient';
import { PERMISSION_CATALOG, seedPermissionCatalog } from '@/lib/permissions-matrix';

export const dynamic = 'force-dynamic';

export default async function PermissionsPage({ searchParams }: { searchParams: Promise<{ employee?: string; department?: string }> }) {
  const session = await requireRole('ADMIN');
  const sp = await searchParams;
  let catalog = await prisma.permission.findMany({ orderBy: [{ group: 'asc' }, { weight: 'asc' }] });
  if (catalog.length === 0) {
    await seedPermissionCatalog();
    catalog = await prisma.permission.findMany({ orderBy: [{ group: 'asc' }, { weight: 'asc' }] });
  }
  if (catalog.length === 0) catalog = PERMISSION_CATALOG.map((p, i) => ({ id: i, key: p.key, group: p.group, label: p.label, description: p.description || null, weight: p.weight || 0 }));

  // P2.C: employees scoped by workspace. Departments = global metadata (unchanged).
  const empFilter = await visibleEmployeesFilter(session);
  const [employees, departments] = await Promise.all([
    prisma.employee.findMany({ where: empFilter, orderBy: { name: 'asc' }, select: { id: true, name: true, role: true, departmentId: true } }),
    prisma.department.findMany({ orderBy: { code: 'asc' }, select: { id: true, name: true, code: true, roleDefault: true } }),
  ]);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Permission matrix</h1>
      <p className="muted text-sm mb-6">Override role mặc định cho từng employee hoặc cả department. Personal &gt; Department &gt; Role. Bỏ trống = lấy theo cấp cao hơn.</p>
      <PermissionsClient catalog={catalog} employees={employees} departments={departments} sp={sp} />
    </div>
  );
}
