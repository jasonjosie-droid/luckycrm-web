import { requireRole } from '@/lib/auth';
import { computeReport, offerBlendedRoiReport } from '@/lib/report-engine';
import AffiliateDashboard from './AffiliateDashboard';

export const dynamic = 'force-dynamic';

export default async function AffiliatePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; group?: string }>;
}) {
  await requireRole('MEDIA_BUYER');
  const sp = await searchParams;

  const dateFrom = sp.from || undefined;
  const dateTo = sp.to || undefined;
  const groupBy = (sp.group as 'day' | 'week' | 'month') || 'day';

  const [trend, blended] = await Promise.all([
    computeReport({ dateFrom, dateTo }, groupBy),
    offerBlendedRoiReport({ dateFrom, dateTo }),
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
        defaultFilters={{ dateFrom: trend.dateFrom, dateTo: trend.dateTo, groupBy: trend.groupBy }}
      />
    </div>
  );
}
