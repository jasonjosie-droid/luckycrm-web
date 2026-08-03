import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const period = searchParams.get('period') || new Date().toISOString().slice(0, 7);
  // audit-wave-1 F-05: MANAGER path was unfiltered by workspace. Scope via employee.
  const isMgr = await hasWsRole(session, 'MANAGER');
  const empFilter = await visibleEmployeesFilter(session);
  const where = isMgr
    ? { period, employee: empFilter }
    : { period, employeeId: (await getActiveEmployeeId(session)) ?? -1 };
  const payrolls = await prisma.payroll.findMany({
    where, include: { employee: { select: { name: true } } },
    orderBy: { employeeId: 'asc' },
  });
  return NextResponse.json({ ok: true, items: payrolls });
}
