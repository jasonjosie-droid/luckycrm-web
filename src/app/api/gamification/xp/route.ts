import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const body = await req.json().catch(() => ({}));
  const { employeeId, points, reason } = body || {};
  if (!employeeId || points == null) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  // audit-wave-1 F-11: verify target employee visible.
  const empFilter = await visibleEmployeesFilter(session);
  const emp = await prisma.employee.findFirst({ where: { AND: [{ id: Number(employeeId) }, empFilter] }, select: { id: true } });
  if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 404 });
  const entry = await prisma.xpLog.create({ data: { employeeId: Number(employeeId), points: Number(points), reason: reason || 'MANUAL' } });
  await audit(session, { action: 'XP.MANUAL', target: 'employee', targetId: employeeId, meta: { points, reason }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, entry });
}
