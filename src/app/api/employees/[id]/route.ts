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
  for (const k of ['name', 'email', 'phone', 'telegramUserId', 'role', 'status', 'note', 'salaryType', 'currency'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  if (body.baseSalary !== undefined) data.baseSalary = Number(body.baseSalary) || 0;
  if (body.hourlyRate !== undefined) data.hourlyRate = Number(body.hourlyRate) || 0;
  if (body.departmentId !== undefined) data.departmentId = body.departmentId;
  try {
    const updated = await prisma.employee.update({ where: { id: Number(id) }, data });
    await audit(session, { action: 'EMPLOYEE.UPDATE', target: 'employee', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, employee: updated });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  await prisma.employee.update({ where: { id: Number(id) }, data: { status: 'DISABLED' } });
  await audit(session, { action: 'EMPLOYEE.DISABLE', target: 'employee', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
