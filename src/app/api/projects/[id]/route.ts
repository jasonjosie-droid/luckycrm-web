import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole, type Session } from '@/lib/auth';
import { visibleProjectsFilter, visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// audit-wave-1 F-02: verify project thuộc active workspace trước khi update/delete.
async function assertVisible(session: Session, id: number): Promise<boolean> {
  const where = await visibleProjectsFilter(session);
  const hit = await prisma.project.findFirst({ where: { AND: [{ id }, where] }, select: { id: true } });
  return !!hit;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const projId = Number(id);
  if (!await assertVisible(session, projId)) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['code', 'name', 'status', 'note'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  // F-02 extra: ownerEmployeeId must be visible employee (same-ws) or null.
  if (body.ownerEmployeeId !== undefined) {
    if (body.ownerEmployeeId === null) {
      data.ownerEmployeeId = null;
    } else {
      const empId = Number(body.ownerEmployeeId);
      const empFilter = await visibleEmployeesFilter(session);
      const emp = await prisma.employee.findFirst({ where: { AND: [{ id: empId }, empFilter] }, select: { id: true } });
      if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 400 });
      data.ownerEmployeeId = empId;
    }
  }
  try {
    const updated = await prisma.project.update({ where: { id: projId }, data });
    await audit(session, { action: 'PROJECT.UPDATE', target: 'project', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, project: updated });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const projId = Number(id);
  if (!await assertVisible(session, projId)) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  await prisma.project.update({ where: { id: projId }, data: { status: 'DISABLED' } });
  await audit(session, { action: 'PROJECT.DISABLE', target: 'project', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
