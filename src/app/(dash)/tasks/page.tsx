import { prisma } from '@/lib/db';
import { requireSession, canWrite, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import TasksClient from './TasksClient';

export const dynamic = 'force-dynamic';

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ status?: string; employee?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const isAdmin = await hasWsRole(session, 'MANAGER');

  // P2.C: workspace scope via assignedEmployee.workspace (Task no direct workspaceId).
  const empFilter = await visibleEmployeesFilter(session);
  const workspaceTaskFilter = { assignedEmployee: empFilter };
  const myEmpId = isAdmin ? null : await getActiveEmployeeId(session);
  const baseWhere = isAdmin
    ? workspaceTaskFilter
    : { AND: [workspaceTaskFilter, { assignedEmployeeId: myEmpId ?? -1 }] };
  const where = {
    AND: [
      baseWhere,
      sp.status ? { status: sp.status } : {},
      sp.employee ? { assignedEmployeeId: Number(sp.employee) } : {},
    ],
  };

  const [tasks, employees, counts] = await Promise.all([
    prisma.task.findMany({
      where,
      include: { assignedEmployee: { select: { name: true } } },
      orderBy: [{ status: 'asc' }, { priority: 'desc' }, { dueDate: 'asc' }],
    }),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.task.groupBy({ by: ['status'], _count: true, where: baseWhere }),
  ]);
  const countMap = Object.fromEntries(counts.map((c) => [c.status, c._count])) as Record<string, number>;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Tasks</h1>
      <p className="muted text-sm mb-4">Task workflow: TODO → IN_PROGRESS → DONE. {isAdmin ? 'Bạn thấy mọi task của team.' : 'Bạn chỉ thấy task được gán cho mình.'}</p>
      <TasksClient
        initial={tasks}
        employees={employees}
        canWrite={await hasWsRole(session, 'MEMBER')}
        isAdmin={isAdmin}
        countMap={countMap}
        sp={sp}
      />
    </div>
  );
}
