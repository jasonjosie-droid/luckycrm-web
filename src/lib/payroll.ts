import { prisma } from './db';
import type { Session } from './auth';
import { scopeWorkspaceId } from './ws-scope';
import { serialize } from './prisma-serialized';

const STANDARD_HOURS_PER_DAY = 8;
const STANDARD_DAYS_PER_MONTH = 22;

function workingDaysInMonth(period: string): number {
  const [y, m] = period.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  let count = 0;
  for (let d = 1; d <= lastDay; d++) {
    const wd = new Date(y, m - 1, d).getDay();
    if (wd !== 0 && wd !== 6) count++;
  }
  return count;
}

// go-live-3f X4: scope employees by workspace to prevent cross-tenant payroll compute.
export async function computePayrollForPeriod(period: string, session?: Session | null) {
  if (!/^\d{4}-\d{2}$/.test(period)) throw new Error('bad-period');
  const ws = session ? await scopeWorkspaceId(session) : undefined;
  const employees = serialize(await prisma.employee.findMany({
    where: { status: 'ACTIVE', ...(ws === undefined ? {} : { workspaceId: ws }) },
    include: {
      attendance: { where: { date: { gte: `${period}-01`, lt: `${period}-32` } } },
    },
  }));

  const expectedHours = workingDaysInMonth(period) * STANDARD_HOURS_PER_DAY;
  const results = [];

  for (const e of employees) {
    const workedHours = e.attendance.reduce((s, r) => s + (r.hoursWorked || 0), 0);
    let totalPay = 0;
    if (e.salaryType === 'MONTHLY') {
      const ratio = expectedHours > 0 ? Math.min(1, workedHours / expectedHours) : 1;
      totalPay = e.baseSalary * ratio;
    } else if (e.salaryType === 'HOURLY') {
      totalPay = workedHours * e.hourlyRate;
    } else {
      totalPay = e.baseSalary;
    }

    const existing = serialize(await prisma.payroll.findUnique({
      where: { employeeId_period: { employeeId: e.id, period } },
    }));

    const bonus = existing?.bonus || 0;
    const deduction = existing?.deduction || 0;
    const finalTotal = totalPay + bonus - deduction;

    const data = {
      salaryType: e.salaryType,
      baseSalary: e.baseSalary,
      workedHours,
      expectedHours,
      hourlyRate: e.hourlyRate,
      totalPay: finalTotal,
      currency: e.currency,
    };

    const payroll = existing && existing.status === 'PAID'
      ? existing
      : await prisma.payroll.upsert({
          where: { employeeId_period: { employeeId: e.id, period } },
          update: { ...data, status: existing?.status === 'APPROVED' ? 'APPROVED' : 'DRAFT' },
          create: { employeeId: e.id, period, ...data, status: 'DRAFT' },
        });
    results.push(payroll);
  }

  return { period, expectedHours, count: results.length, payrolls: results };
}
