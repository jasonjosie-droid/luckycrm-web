import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { buildCsv, csvResponse, type CsvColumn } from '@/lib/csv';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Row = {
  campaignName: string; campaignId: string | null; status: string | null;
  budgetAmount: number | null; currency: string | null;
  clicks: number | null; impressions: number | null; ctr: number | null; avgCpc: number | null; cost: number | null;
  lastUpdatedAt: Date | null;
  account: { cid: string; accountName: string | null; assignedEmployee: { name: string } | null; project: { name: string } | null };
};

const COLUMNS: CsvColumn<Row>[] = [
  { header: 'CID',          value: (r) => r.account.cid },
  { header: 'Account',      value: (r) => r.account.accountName },
  { header: 'Project',      value: (r) => r.account.project?.name },
  { header: 'Employee',     value: (r) => r.account.assignedEmployee?.name },
  { header: 'Campaign ID',  value: (r) => r.campaignId },
  { header: 'Campaign name',value: (r) => r.campaignName },
  { header: 'Status',       value: (r) => r.status },
  { header: 'Budget',       value: (r) => r.budgetAmount },
  { header: 'Currency',     value: (r) => r.currency },
  { header: 'Clicks',       value: (r) => r.clicks },
  { header: 'Impressions',  value: (r) => r.impressions },
  { header: 'CTR (%)',      value: (r) => r.ctr },
  { header: 'Avg CPC',      value: (r) => r.avgCpc },
  { header: 'Cost',         value: (r) => r.cost },
  { header: 'Last updated', value: (r) => r.lastUpdatedAt },
];

export async function GET(req: Request) {
  const session = await requireSession();
  // audit-wave-2 F-17: export.bulk power gate.
  if (!session.isSystem) {
    const gate = await checkFounderPowerApi('export.bulk');
    if (gate instanceof Response) return gate;
  }
  const accFilter = await visibleAccountsFilter(session);
  const rows = await prisma.campaign.findMany({
    where: Object.keys(accFilter).length ? { account: accFilter } : {},
    orderBy: { lastUpdatedAt: 'desc' },
    include: { account: { select: { cid: true, accountName: true, assignedEmployee: { select: { name: true } }, project: { select: { name: true } } } } },
  });
  await audit(session, { action: 'EXPORT.CAMPAIGNS', meta: { count: rows.length }, ip: ipFromRequest(req) });
  return csvResponse('campaigns', buildCsv(rows as Row[], COLUMNS));
}
