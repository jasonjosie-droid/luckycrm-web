import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  await requireSession();
  const employees = await prisma.employee.findMany({
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { accounts: true, loginEmails: true } } },
  });
  return NextResponse.json({ ok: true, items: employees });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { name, email, phone, telegramUserId, role, status, note, salaryType, baseSalary, hourlyRate, currency, departmentId } = body || {};
  if (!name) return NextResponse.json({ ok: false, error: 'name-required' }, { status: 400 });
  try {
    const created = await prisma.employee.create({
      data: {
        name, email: email || null, phone: phone || null, telegramUserId: telegramUserId || null,
        role: role || 'MEDIA_BUYER', status: status || 'ACTIVE', note: note || null,
        salaryType: salaryType || 'MONTHLY',
        baseSalary: Number(baseSalary) || 0,
        hourlyRate: Number(hourlyRate) || 0,
        currency: currency || 'VND',
        departmentId: departmentId ?? null,
      },
    });
    await audit(session, { action: 'EMPLOYEE.CREATE', target: 'employee', targetId: created.id, meta: { name, email }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, employee: created });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
