import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleProjectsFilter, visibleEmployeesFilter } from '@/lib/access';
import ProjectsClient from './ProjectsClient';

export const dynamic = 'force-dynamic';

export default async function ProjectsPage() {
  const session = await requireSession();
  const [projFilter, empFilter] = await Promise.all([visibleProjectsFilter(session), visibleEmployeesFilter(session)]);
  const [projects, employees] = await Promise.all([
    prisma.project.findMany({
      where: projFilter,
      include: { ownerEmployee: { select: { name: true } }, _count: { select: { accounts: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true } }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Projects</h1>
      <p className="muted text-sm mb-6">Gom CID/campaign theo project. MANAGER+ tạo/sửa, ADMIN+ disable.</p>
      <ProjectsClient initial={projects} employees={employees} canWrite={await hasWsRole(session, 'MANAGER')} canDelete={await hasWsRole(session, 'ADMIN')} />
    </div>
  );
}
