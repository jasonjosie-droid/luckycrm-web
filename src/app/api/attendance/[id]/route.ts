import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['status', 'hoursWorked', 'note'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  const updated = await prisma.attendanceRecord.update({ where: { id: Number(id) }, data });
  await audit(session, { action: 'ATTENDANCE.UPDATE', target: 'attendance', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, record: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  await prisma.attendanceRecord.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'ATTENDANCE.DELETE', target: 'attendance', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
