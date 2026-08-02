import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const TYPES = ['SPEND', 'CLICKS', 'CTR', 'TASKS'];

export async function GET(req: Request) {
  await requireSession();
  const { searchParams } = new URL(req.url);
  const period = searchParams.get('period') || undefined;
  const goals = await prisma.goal.findMany({
    where: { period },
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
