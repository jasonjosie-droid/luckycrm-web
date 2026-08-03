import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const ALLOWED_STATUS = ['DRAFT', 'APPROVED', 'PAID'];

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const payrollId = Number(id);
  const body = await req.json().catch(() => ({}));

  // audit-wave-1 F-05: verify payroll's employee thuộc active workspace.
  const empFilter = await visibleEmployeesFilter(session);
  const existingRaw = await prisma.payroll.findFirst({
    where: { AND: [{ id: payrollId }, { employee: empFilter }] },
  });
  if (!existingRaw) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  // E3: db.ts extension converts Decimal → number at runtime; coerce type-side.
  const existing = existingRaw as unknown as {
    bonus: number; deduction: number; approvedBy: string | null; paidAt: Date | null;
    salaryType: string; workedHours: number; hourlyRate: number; expectedHours: number; baseSalary: number;
  };

  const data: Record<string, unknown> = {};
  if (body.bonus !== undefined) data.bonus = Number(body.bonus) || 0;
  if (body.deduction !== undefined) data.deduction = Number(body.deduction) || 0;
  if (body.note !== undefined) data.note = body.note;
  if (body.status !== undefined) {
    if (!ALLOWED_STATUS.includes(body.status)) return NextResponse.json({ ok: false, error: 'bad-status' }, { status: 400 });
    if (body.status === 'PAID' && !await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'only-admin-marks-paid' }, { status: 403 });
    data.status = body.status;
    if (body.status === 'APPROVED' && !existing.approvedBy) data.approvedBy = session.email;
    if (body.status === 'PAID' && !existing.paidAt) { data.paidAt = new Date(); data.paidBy = session.email; }
  }

  const nextBonus = data.bonus ?? existing.bonus;
  const nextDed = data.deduction ?? existing.deduction;
  const base = existing.salaryType === 'HOURLY'
    ? existing.workedHours * existing.hourlyRate
    : existing.salaryType === 'MONTHLY'
      ? (existing.expectedHours > 0 ? existing.baseSalary * Math.min(1, existing.workedHours / existing.expectedHours) : existing.baseSalary)
      : existing.baseSalary;
  data.totalPay = base + Number(nextBonus) - Number(nextDed);

  const updated = await prisma.payroll.update({ where: { id: payrollId }, data });
  await audit(session, { action: 'PAYROLL.UPDATE', target: 'payroll', targetId: payrollId, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, payroll: updated });
}
