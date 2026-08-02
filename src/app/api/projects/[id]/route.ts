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
  for (const k of ['code', 'name', 'status', 'note'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  if (body.ownerEmployeeId !== undefined) data.ownerEmployeeId = body.ownerEmployeeId;
  try {
    const updated = await prisma.project.update({ where: { id: Number(id) }, data });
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
  await prisma.project.update({ where: { id: Number(id) }, data: { status: 'DISABLED' } });
  await audit(session, { action: 'PROJECT.DISABLE', target: 'project', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
