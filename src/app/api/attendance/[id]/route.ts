import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole, type Session } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// audit-wave-1 F-04: verify attendance record's employee thuộc active workspace.
async function findVisibleRecord(session: Session, id: number) {
  const empFilter = await visibleEmployeesFilter(session);
  return prisma.attendanceRecord.findFirst({
    where: { AND: [{ id }, { employee: empFilter }] },
  });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const recId = Number(id);
  const existing = await findVisibleRecord(session, recId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['status', 'hoursWorked', 'note'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  const updated = await prisma.attendanceRecord.update({ where: { id: recId }, data });
  await audit(session, { action: 'ATTENDANCE.UPDATE', target: 'attendance', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, record: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const recId = Number(id);
  const existing = await findVisibleRecord(session, recId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.attendanceRecord.delete({ where: { id: recId } });
  await audit(session, { action: 'ATTENDANCE.DELETE', target: 'attendance', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
