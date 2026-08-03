import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { serialize } from '@/lib/prisma-serialized';
import PayrollClient from './PayrollClient';

export const dynamic = 'force-dynamic';

function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const period = sp.period && /^\d{4}-\d{2}$/.test(sp.period) ? sp.period : currentPeriod();
  const isManager = await hasWsRole(session, 'MANAGER');
  const isAdmin = await hasWsRole(session, 'ADMIN');

  // audit-wave-1 F-05: MANAGER path was unfiltered by workspace.
  const empFilter = await visibleEmployeesFilter(session);
  const where = isManager
    ? { period, employee: empFilter }
    : { period, employeeId: (await getActiveEmployeeId(session)) ?? -1 };
  const payrolls = await prisma.payroll.findMany({
    where, include: { employee: { select: { name: true } } },
    orderBy: { employeeId: 'asc' },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Payroll</h1>
      <p className="muted text-sm mb-4">Tính lương theo tháng. MANAGER+ compute + approve, ADMIN+ mark paid.</p>
      <PayrollClient initial={serialize(payrolls)} period={period} isManager={isManager} isAdmin={isAdmin} />
    </div>
  );
}
