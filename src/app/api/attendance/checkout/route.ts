import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  const employeeId = await getActiveEmployeeId(session);
  if (!employeeId) return NextResponse.json({ ok: false, error: 'no-employee-linked' }, { status: 400 });
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date();

  const existing = await prisma.attendanceRecord.findUnique({
    where: { employeeId_date: { employeeId, date: today } },
  });
  if (!existing?.checkInAt) {
    return NextResponse.json({ ok: false, error: 'not-checked-in' }, { status: 400 });
  }

  const hoursWorked = Math.round(((now.getTime() - new Date(existing.checkInAt).getTime()) / 3_600_000) * 100) / 100;
  const record = await prisma.attendanceRecord.update({
    where: { id: existing.id },
    data: { checkOutAt: now, hoursWorked },
  });
  await audit(session, { action: 'ATTENDANCE.CHECKOUT', target: 'attendance', targetId: record.id, meta: { date: today, hoursWorked }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, record });
}
