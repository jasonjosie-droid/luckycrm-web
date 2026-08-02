import { requireRole } from '@/lib/auth';
import { computeReport, offerBlendedRoiReport, type ReportGroupBy } from '@/lib/report-engine';
import { prisma } from '@/lib/db';
import { visibleAccountsFilter } from '@/lib/access';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import AffiliateDashboard from './AffiliateDashboard';
import AiPanel from '@/components/AiPanel';

export const dynamic = 'force-dynamic';

const VALID_GROUPS: ReportGroupBy[] = ['day', 'week', 'month', 'offer', 'domain', 'profile', 'employee', 'currency', 'country', 'manager'];

export default async function AffiliatePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; group?: string; hideZero?: string }>;
}) {
  const session = await requireRole('MEDIA_BUYER');
  const sp = await searchParams;

  const dateFrom = sp.from || undefined;
  const dateTo = sp.to || undefined;
  const rawGroup = sp.group as ReportGroupBy;
  const groupBy: ReportGroupBy = VALID_GROUPS.includes(rawGroup) ? rawGroup : 'day';
  const hideZero = sp.hideZero === '1';

  // P-B.3b: scope top accounts + reports by workspace via the shared resolver, which
  // also honors the system view-mode lens (undefined = 'all'; a number scopes; -1 =
  // no active ws → blocks, fail-safe). Replaces the raw-cookie hotfix that leaked when
  // a non-system session had no active-workspace cookie.
  const accFilter = await visibleAccountsFilter(session);
  const reportWorkspaceId = await scopeWorkspaceId(session);
  const spendFilter = hideZero
    ? { OR: [{ spendTotal: { gt: 0 } }, { campaignsCost: { gt: 0 } }, { totalSpendAmount: { gt: 0 } }] }
    : { totalSpendAmount: { not: null } };

  const [trend, blended, topAccounts] = await Promise.all([
    computeReport({ dateFrom, dateTo, workspaceId: reportWorkspaceId }, groupBy),
    offerBlendedRoiReport({ dateFrom, dateTo, workspaceId: reportWorkspaceId }),
    prisma.googleAdsAccount.findMany({
      where: { AND: [accFilter, spendFilter] },
      orderBy: { lastSeenAt: 'desc' },
      take: 20,
      select: {
        cid: true, accountName: true, currency: true, country: true,
        businessName: true, isManager: true, balanceAmount: true, totalSpendAmount: true,
      },
    }),
  ]);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Affiliate Dashboard</h1>
      <p className="muted text-sm mb-6">
        Blended ROI + commission KPI. Range {trend.dateFrom} → {trend.dateTo}. Group by {trend.groupBy}.
      </p>
      <AffiliateDashboard
        summary={trend}
        offers={blended}
        defaultFilters={{ dateFrom: trend.dateFrom, dateTo: trend.dateTo, groupBy: trend.groupBy, hideZero }}
      />
      <div className="mt-6">
        <AiPanel accounts={topAccounts} />
      </div>
    </div>
  );
}
