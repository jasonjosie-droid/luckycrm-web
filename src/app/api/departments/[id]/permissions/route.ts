import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const items = await prisma.departmentPermission.findMany({ where: { departmentId: Number(id) } });
  return NextResponse.json({ ok: true, items });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const departmentId = Number(id);
  const body = await req.json().catch(() => ({}));
  const overrides: Array<{ key: string; granted: boolean | null }> = body?.overrides || [];

  for (const o of overrides) {
    if (!o?.key) continue;
    if (o.granted === null || o.granted === undefined) {
      await prisma.departmentPermission.deleteMany({ where: { departmentId, permissionKey: o.key } });
    } else {
      await prisma.departmentPermission.upsert({
        where: { departmentId_permissionKey: { departmentId, permissionKey: o.key } },
        update: { granted: !!o.granted },
        create: { departmentId, permissionKey: o.key, granted: !!o.granted },
      });
    }
  }
  await audit(session, { action: 'PERMISSION.DEPARTMENT_UPDATE', target: 'department', targetId: id, meta: { count: overrides.length }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, count: overrides.length });
}
