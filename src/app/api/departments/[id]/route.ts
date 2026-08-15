import { NextResponse } from 'next/server';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleDepartmentsFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// go-live-3f X1b: verify dept thuộc active workspace trước khi update/delete.
async function assertVisible(session: Awaited<ReturnType<typeof requireSession>>, id: number) {
  const where = await visibleDepartmentsFilter(session);
  const hit = await prisma.department.findFirst({ where: { AND: [{ id }, where] }, select: { id: true } });
  return !!hit;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const deptId = Number(id);
  if (!await assertVisible(session, deptId)) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['name', 'code', 'description', 'roleDefault', 'status'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  try {
    const dept = await prisma.department.update({ where: { id: deptId }, data });
    await audit(session, { action: 'DEPARTMENT.UPDATE', target: 'department', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, department: dept });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const deptId = Number(id);
  if (!await assertVisible(session, deptId)) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  await prisma.employee.updateMany({ where: { departmentId: deptId }, data: { departmentId: null } });
  await prisma.department.delete({ where: { id: deptId } });
  await audit(session, { action: 'DEPARTMENT.DELETE', target: 'department', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
