import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { resolvePermissionsForEmployee } from '@/lib/permissions-matrix';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const resolved = await resolvePermissionsForEmployee(Number(id));
  return NextResponse.json({ ok: true, resolved });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const employeeId = Number(id);
  const body = await req.json().catch(() => ({}));
  const overrides: Array<{ key: string; granted: boolean | null }> = body?.overrides || [];

  for (const o of overrides) {
    if (!o?.key) continue;
    if (o.granted === null || o.granted === undefined) {
      await prisma.employeePermission.deleteMany({ where: { employeeId, permissionKey: o.key } });
    } else {
      await prisma.employeePermission.upsert({
        where: { employeeId_permissionKey: { employeeId, permissionKey: o.key } },
        update: { granted: !!o.granted },
        create: { employeeId, permissionKey: o.key, granted: !!o.granted },
      });
    }
  }
  await audit(session, { action: 'PERMISSION.EMPLOYEE_UPDATE', target: 'employee', targetId: id, meta: { count: overrides.length }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, count: overrides.length });
}
