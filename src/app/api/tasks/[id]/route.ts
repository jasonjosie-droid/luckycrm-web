import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canWrite, hasAtLeast , hasWsRole } from '@/lib/auth';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const STATUS = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELED'];

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const taskId = Number(id);
  const body = await req.json().catch(() => ({}));

  const existing = await prisma.task.findUnique({ where: { id: taskId } });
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
  if (body.assignedEmployeeId !== undefined) data.assignedEmployeeId = body.assignedEmployeeId;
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
  await prisma.task.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'TASK.DELETE', target: 'task', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
