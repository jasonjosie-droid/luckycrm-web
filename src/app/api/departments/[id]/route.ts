import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['name', 'code', 'description', 'roleDefault', 'status'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  try {
    const dept = await prisma.department.update({ where: { id: Number(id) }, data });
    await audit(session, { action: 'DEPARTMENT.UPDATE', target: 'department', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, department: dept });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  await prisma.employee.updateMany({ where: { departmentId: Number(id) }, data: { departmentId: null } });
  await prisma.department.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'DEPARTMENT.DELETE', target: 'department', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
