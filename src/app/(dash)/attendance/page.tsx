import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { serialize } from '@/lib/prisma-serialized';
import AttendanceClient from './AttendanceClient';

export const dynamic = 'force-dynamic';

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ month?: string; employee?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : currentMonth();
  const isManager = await hasWsRole(session, 'MANAGER');

  const today = new Date().toISOString().slice(0, 10);
  const myEmployeeId = await getActiveEmployeeId(session);
  const myToday = myEmployeeId
    ? await prisma.attendanceRecord.findUnique({ where: { employeeId_date: { employeeId: myEmployeeId, date: today } } })
    : null;

  const targetEmployeeId = isManager ? (sp.employee ? Number(sp.employee) : undefined) : (myEmployeeId ?? -1);
  // P2.C: attendance records scoped via employee.workspace.
  const empFilter = await visibleEmployeesFilter(session);

  const [records, employees] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: {
        AND: [
          { date: { gte: `${month}-01`, lt: `${month}-32` } },
          targetEmployeeId != null ? { employeeId: targetEmployeeId } : {},
          { employee: empFilter },
        ],
      },
      include: { employee: { select: { name: true } } },
      orderBy: [{ date: 'desc' }, { employeeId: 'asc' }],
    }),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Attendance</h1>
      <p className="muted text-sm mb-4">Chấm công daily. {isManager ? 'Xem tất cả nhân sự, chỉnh sửa, thêm record thủ công.' : 'Xem record của mình.'}</p>
      <AttendanceClient
        myToday={serialize(myToday)}
        records={serialize(records)}
        employees={employees}
        isManager={isManager}
        canCheckIn={!!myEmployeeId}
        month={month}
        sp={sp}
      />
    </div>
  );
}
