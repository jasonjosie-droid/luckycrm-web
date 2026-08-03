import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const STATUS = ['PRESENT', 'LATE', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY'];

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const month = searchParams.get('month') || new Date().toISOString().slice(0, 7);
  const employeeParam = searchParams.get('employee');

  const employeeId = await hasWsRole(session, 'MANAGER')
    ? (employeeParam ? Number(employeeParam) : undefined)
    : (await getActiveEmployeeId(session) ?? -1);

  const start = `${month}-01`;
  const end = `${month}-32`;

  const records = await prisma.attendanceRecord.findMany({
    where: {
      date: { gte: start, lt: end },
      employeeId,
    },
    include: { employee: { select: { name: true } } },
    orderBy: [{ date: 'desc' }, { employeeId: 'asc' }],
  });
  return NextResponse.json({ ok: true, items: records });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { employeeId, date, status, hoursWorked, note } = body || {};
  if (!employeeId || !date) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  if (status && !STATUS.includes(status)) return NextResponse.json({ ok: false, error: 'bad-status' }, { status: 400 });
  try {
    const record = await prisma.attendanceRecord.upsert({
      where: { employeeId_date: { employeeId: Number(employeeId), date } },
      update: { status: status || undefined, hoursWorked: hoursWorked ?? undefined, note: note ?? undefined },
      create: { employeeId: Number(employeeId), date, status: status || 'PRESENT', hoursWorked: hoursWorked || 0, note: note || null },
    });
    await audit(session, { action: 'ATTENDANCE.MANUAL', target: 'attendance', targetId: record.id, meta: { employeeId, date, status }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, record });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
