import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const TYPES = ['SPEND', 'CLICKS', 'CTR', 'TASKS'];

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const period = searchParams.get('period') || undefined;
  // audit-wave-1 F-06: scope goals via visible employees.
  const empFilter = await visibleEmployeesFilter(session);
  const goals = await prisma.goal.findMany({
    where: { period, employee: empFilter },
    include: { employee: { select: { name: true } } },
    orderBy: [{ period: 'desc' }, { employeeId: 'asc' }],
  });
  return NextResponse.json({ ok: true, items: goals });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { employeeId, period, type, targetValue, unit, note } = body || {};
  if (!employeeId || !period || !type || targetValue == null) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  if (!TYPES.includes(type)) return NextResponse.json({ ok: false, error: 'bad-type' }, { status: 400 });
  if (!/^\d{4}-\d{2}$/.test(period)) return NextResponse.json({ ok: false, error: 'bad-period' }, { status: 400 });
  // F-06: verify employeeId visible before upsert.
  const empFilter = await visibleEmployeesFilter(session);
  const emp = await prisma.employee.findFirst({ where: { AND: [{ id: Number(employeeId) }, empFilter] }, select: { id: true } });
  if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 404 });
  try {
    const goal = await prisma.goal.upsert({
      where: { employeeId_period_type: { employeeId: Number(employeeId), period, type } },
      update: { targetValue: Number(targetValue), unit: unit || null, note: note || null },
      create: { employeeId: Number(employeeId), period, type, targetValue: Number(targetValue), unit: unit || null, note: note || null },
    });
    await audit(session, { action: 'GOAL.UPSERT', target: 'goal', targetId: goal.id, meta: { employeeId, period, type, targetValue }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, goal });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
