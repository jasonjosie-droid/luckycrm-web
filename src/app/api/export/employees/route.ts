import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { serialize } from '@/lib/prisma-serialized';
import { buildWorkbook, xlsxResponse, type WorkbookColumn } from '@/lib/export/xlsx-workbook.mjs';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = {
  name: string; email: string | null; phone: string | null;
  role: string; status: string;
  salaryType: string; baseSalary: number; hourlyRate: number; currency: string;
  department: { code: string; name: string } | null;
  _count: { accounts: number; loginEmails: number; tasks: number };
};

const COLUMNS: WorkbookColumn<Row>[] = [
  { header: 'Name',     value: (r) => r.name },
  { header: 'Email',    value: (r) => r.email },
  { header: 'Phone',    value: (r) => r.phone },
  { header: 'Role',     value: (r) => r.role },
  { header: 'Status',   value: (r) => r.status },
  { header: 'Department', value: (r) => r.department?.code },
  { header: 'Salary type', value: (r) => r.salaryType },
  { header: 'Base salary', value: (r) => r.baseSalary },
  { header: 'Hourly rate', value: (r) => r.hourlyRate },
  { header: 'Currency', value: (r) => r.currency },
  { header: 'Accounts', value: (r) => r._count.accounts },
  { header: 'Login emails', value: (r) => r._count.loginEmails },
  { header: 'Tasks',    value: (r) => r._count.tasks },
];

export async function GET(req: Request) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  // audit-wave-2 F-17: export.bulk power gate.
  if (!session.isElevated) {
    const gate = await checkFounderPowerApi('export.bulk');
    if (gate instanceof Response) return gate;
  }
  // go-live-3f X4: scope export to active workspace (cross-ws data exfil fix).
  const where = await visibleEmployeesFilter(session);
  const rows = await prisma.employee.findMany({
    where,
    orderBy: { name: 'asc' },
    include: { department: { select: { code: true, name: true } }, _count: { select: { accounts: true, loginEmails: true, tasks: true } } },
  });
  await audit(session, { action: 'EXPORT.EMPLOYEES', meta: { count: rows.length, format: 'xlsx' }, ip: ipFromRequest(req) });
  return xlsxResponse('employees', buildWorkbook(serialize(rows) as Row[], COLUMNS, 'Employees'));
}
