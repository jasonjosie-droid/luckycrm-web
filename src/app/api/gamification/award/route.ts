import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';
import { autoEvaluateBadges } from '@/lib/gamification';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { employeeId, badgeId, note, mode } = body || {};
  if (!employeeId) return NextResponse.json({ ok: false, error: 'employeeId-required' }, { status: 400 });
  // audit-wave-1 F-11: verify target employee visible in caller's workspace.
  const empFilter = await visibleEmployeesFilter(session);
  const emp = await prisma.employee.findFirst({ where: { AND: [{ id: Number(employeeId) }, empFilter] }, select: { id: true } });
  if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 404 });

  if (mode === 'auto') {
    const granted = await autoEvaluateBadges(Number(employeeId), session.sub);
    await audit(session, { action: 'BADGE.AUTO_EVAL', target: 'employee', targetId: employeeId, meta: { granted }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, granted });
  }

  if (!badgeId) return NextResponse.json({ ok: false, error: 'badgeId-required' }, { status: 400 });
  try {
    const award = await prisma.employeeBadge.create({ data: { employeeId: Number(employeeId), badgeId: Number(badgeId), awardedById: session.sub, note: note || null } });
    await audit(session, { action: 'BADGE.AWARD', target: 'employee', targetId: employeeId, meta: { badgeId }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, award });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
