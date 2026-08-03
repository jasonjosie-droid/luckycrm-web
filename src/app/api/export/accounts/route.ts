import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { buildCsv, csvResponse, type CsvColumn } from '@/lib/csv';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = {
  cid: string; accountName: string | null; currency: string | null;
  status: string | null; computedStatus: string | null;
  permissionLevel: string | null; accountType: string | null;
  hiddenLimitAmount: number | null; currentThresholdAmount: number | null;
  balanceAmount: number | null; totalSpendAmount: number | null;
  billingDate: string | null; billingRemainingDays: number | null;
  paymentMethodType: string | null; paymentMethodLast4: string | null; paymentStatus: string | null;
  lastSyncAt: Date | null;
  loginEmail: { loginEmail: string } | null;
  project: { name: string; code: string } | null;
  assignedEmployee: { name: string } | null;
  _count: { campaigns: number };
};

const COLUMNS: CsvColumn<Row>[] = [
  { header: 'CID',            value: (r) => r.cid },
  { header: 'Account name',   value: (r) => r.accountName },
  { header: 'Login email',    value: (r) => r.loginEmail?.loginEmail },
  { header: 'Project',        value: (r) => r.project?.name },
  { header: 'Employee',       value: (r) => r.assignedEmployee?.name },
  { header: 'Currency',       value: (r) => r.currency },
  { header: 'Status',         value: (r) => r.status },
  { header: 'Computed status',value: (r) => r.computedStatus },
  { header: 'Permission',     value: (r) => r.permissionLevel },
  { header: 'Account type',   value: (r) => r.accountType },
  { header: 'Hidden limit',   value: (r) => r.hiddenLimitAmount },
  { header: 'Threshold',      value: (r) => r.currentThresholdAmount },
  { header: 'Balance',        value: (r) => r.balanceAmount },
  { header: 'Total spend',    value: (r) => r.totalSpendAmount },
  { header: 'Billing date',   value: (r) => r.billingDate },
  { header: 'Remaining days', value: (r) => r.billingRemainingDays },
  { header: 'Payment type',   value: (r) => r.paymentMethodType },
  { header: 'Card last4',     value: (r) => r.paymentMethodLast4 },
  { header: 'Payment status', value: (r) => r.paymentStatus },
  { header: 'Campaigns count',value: (r) => r._count.campaigns },
  { header: 'Last sync',      value: (r) => r.lastSyncAt },
];

export async function GET(req: Request) {
  const session = await requireSession();
  // audit-wave-2 F-17: export.bulk power gate for non-SYSTEM callers.
  if (!session.isSystem) {
    const gate = await checkFounderPowerApi('export.bulk');
    if (gate instanceof Response) return gate;
  }
  const { searchParams } = new URL(req.url);
  const baseWhere = await visibleAccountsFilter(session);
  const where = {
    ...baseWhere,
    ...(searchParams.get('q') ? { OR: [{ cid: { contains: searchParams.get('q')! } }, { accountName: { contains: searchParams.get('q')! } }] } : {}),
    ...(searchParams.get('status') ? { computedStatus: searchParams.get('status')! } : {}),
    ...(searchParams.get('project') ? { projectId: Number(searchParams.get('project')) } : {}),
    ...(searchParams.get('employee') ? { assignedEmployeeId: Number(searchParams.get('employee')) } : {}),
  };
  const rows = await prisma.googleAdsAccount.findMany({
    where, orderBy: { updatedAt: 'desc' },
    include: { loginEmail: { select: { loginEmail: true } }, project: { select: { name: true, code: true } }, assignedEmployee: { select: { name: true } }, _count: { select: { campaigns: true } } },
  });
  await audit(session, { action: 'EXPORT.ACCOUNTS', meta: { count: rows.length, filters: Object.fromEntries(searchParams) }, ip: ipFromRequest(req) });
  return csvResponse('accounts', buildCsv(rows as Row[], COLUMNS));
}
