import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canWrite, hasAtLeast , hasWsRole, type Session } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const STATUS = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELED'];

// audit-wave-1 F-03: verify task's assignedEmployee thuộc active workspace.
// Task chưa có workspaceId column trực tiếp → scope qua Employee (P2.C hotfix).
async function findVisibleTask(session: Session, id: number) {
  const empFilter = await visibleEmployeesFilter(session);
  return prisma.task.findFirst({
    where: {
      AND: [
        { id },
        { OR: [{ assignedEmployeeId: null }, { assignedEmployee: empFilter }] },
      ],
    },
  });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const taskId = Number(id);
  const body = await req.json().catch(() => ({}));

  const existing = await findVisibleTask(session, taskId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (!await hasWsRole(session, 'MANAGER')) {
    const empId = await getActiveEmployeeId(session);
    if (existing.assignedEmployeeId !== empId) {
      return NextResponse.json({ ok: false, error: 'not-your-task' }, { status: 403 });
    }
  }

  const data: Record<string, unknown> = {};
  for (const k of ['title', 'description', 'priority', 'dueDate', 'relatedCid'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  // F-03: if reassigning, new employee must also be visible.
  if (body.assignedEmployeeId !== undefined) {
    if (body.assignedEmployeeId === null) {
      data.assignedEmployeeId = null;
    } else {
      const empFilter = await visibleEmployeesFilter(session);
      const emp = await prisma.employee.findFirst({ where: { AND: [{ id: Number(body.assignedEmployeeId) }, empFilter] }, select: { id: true } });
      if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 400 });
      data.assignedEmployeeId = Number(body.assignedEmployeeId);
    }
  }
  if (body.status !== undefined) {
    if (!STATUS.includes(body.status)) return NextResponse.json({ ok: false, error: 'bad-status' }, { status: 400 });
    data.status = body.status;
    if (body.status === 'DONE' && !existing.completedAt) data.completedAt = new Date();
    if (body.status !== 'DONE' && existing.completedAt) data.completedAt = null;
  }

  const updated = await prisma.task.update({ where: { id: taskId }, data });
  await audit(session, { action: 'TASK.UPDATE', target: 'task', targetId: taskId, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, task: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const taskId = Number(id);
  const existing = await findVisibleTask(session, taskId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.task.delete({ where: { id: taskId } });
  await audit(session, { action: 'TASK.DELETE', target: 'task', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
