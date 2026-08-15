import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole, type Session } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// audit-wave-1 F-01: verify employee thuộc active workspace trước khi update/delete.
async function assertVisible(session: Session, id: number): Promise<boolean> {
  const where = await visibleEmployeesFilter(session);
  const hit = await prisma.employee.findFirst({ where: { AND: [{ id }, where] }, select: { id: true } });
  return !!hit;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const empId = Number(id);
  if (!await assertVisible(session, empId)) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['name', 'email', 'phone', 'telegramUserId', 'role', 'status', 'note', 'salaryType', 'currency'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  if (body.baseSalary !== undefined) data.baseSalary = Number(body.baseSalary) || 0;
  if (body.hourlyRate !== undefined) data.hourlyRate = Number(body.hourlyRate) || 0;
  // F-01 extra: if departmentId provided, verify it belongs to caller's ws (via Department scope).
  if (body.departmentId !== undefined) {
    if (body.departmentId === null) {
      data.departmentId = null;
    } else {
      const deptId = Number(body.departmentId);
      const { visibleDepartmentsFilter } = await import('@/lib/access');
      const deptFilter = await visibleDepartmentsFilter(session);
      const dept = await prisma.department.findFirst({ where: { AND: [{ id: deptId }, deptFilter] }, select: { id: true } });
      if (!dept) return NextResponse.json({ ok: false, error: 'department-not-visible' }, { status: 400 });
      data.departmentId = deptId;
    }
  }
  try {
    const updated = await prisma.employee.update({ where: { id: empId }, data });
    await audit(session, { action: 'EMPLOYEE.UPDATE', target: 'employee', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, employee: updated });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'LEADER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const empId = Number(id);
  if (!await assertVisible(session, empId)) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  await prisma.employee.update({ where: { id: empId }, data: { status: 'DISABLED' } });
  await audit(session, { action: 'EMPLOYEE.DISABLE', target: 'employee', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
