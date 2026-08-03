import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { getActiveEmployeeId } from '@/lib/employee-context';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const period = searchParams.get('period') || new Date().toISOString().slice(0, 7);
  const where = await hasWsRole(session, 'MANAGER')
    ? { period }
    : { period, employeeId: (await getActiveEmployeeId(session)) ?? -1 };
  const payrolls = await prisma.payroll.findMany({
    where, include: { employee: { select: { name: true } } },
    orderBy: { employeeId: 'asc' },
  });
  return NextResponse.json({ ok: true, items: payrolls });
}
