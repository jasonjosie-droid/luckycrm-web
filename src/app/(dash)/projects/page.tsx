import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast } from '@/lib/auth';
import ProjectsClient from './ProjectsClient';

export const dynamic = 'force-dynamic';

export default async function ProjectsPage() {
  const session = await requireSession();
  const [projects, employees] = await Promise.all([
    prisma.project.findMany({
      include: { ownerEmployee: { select: { name: true } }, _count: { select: { accounts: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.employee.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true } }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Projects</h1>
      <p className="muted text-sm mb-6">Gom CID/campaign theo project. MANAGER+ tạo/sửa, ADMIN+ disable.</p>
      <ProjectsClient initial={projects} employees={employees} canWrite={hasAtLeast(session.role, 'MANAGER')} canDelete={hasAtLeast(session.role, 'ADMIN')} />
    </div>
  );
}
