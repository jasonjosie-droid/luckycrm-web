import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { parseLayout } from '@/lib/widgets';
import { fetchWidgetData } from '@/lib/widget-data';
import { visibleAccountsFilter } from '@/lib/access';
import { withWorkspaceScope } from '@/lib/ws-scope';
import DashboardGrid from './DashboardGrid';
import TrendChart from '@/components/TrendChart';
import Badge from '@/components/Badge';
import DashboardFilter from './DashboardFilter';
import { fmtMoney, fmtNumber, fmtPct, relTime } from '@/lib/format';

export const dynamic = 'force-dynamic';

const RANGE_DAYS: Record<string, number> = { '7d': 7, '14d': 14, '30d': 30, '90d': 90 };

function isoDate(d: Date) { return d.toISOString().slice(0, 10); }

function buildRange(rangeKey: string) {
  const days = RANGE_DAYS[rangeKey] ?? 7;
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - days + 1);
  const prevEnd = new Date(start);
  prevEnd.setDate(start.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevEnd.getDate() - days + 1);
  return { startStr: isoDate(start), endStr: isoDate(today), prevStartStr: isoDate(prevStart), prevEndStr: isoDate(prevEnd), days };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string; compare?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const rangeKey = sp.range && RANGE_DAYS[sp.range] ? sp.range : '7d';
  const compare = sp.compare !== '0';
  const { startStr, endStr, prevStartStr, prevEndStr, days } = buildRange(rangeKey);

  const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { dashboardLayout: true } });
  const layout = parseLayout(user?.dashboardLayout);
  // P2.b hotfix (2026-08-02): "Trend nâng cao" + "Campaign monitoring" leaked
  // cross-workspace data. Scope all direct DB reads via visibleAccountsFilter.
  const accFilter = await visibleAccountsFilter(session);

  // P-B.2: scope all dashboard reads (incl. widgets) to the active workspace.
  const [widgetResults, metrics, metricsPrev, monitoring] = await withWorkspaceScope(session, () => Promise.all([
    Promise.all(layout.map(async (id) => [id, await fetchWidgetData(id, session)] as const)),
    prisma.campaignDailyMetric.findMany({
      where: { AND: [{ date: { gte: startStr, lte: endStr } }, { campaign: { account: accFilter } }] },
      orderBy: { date: 'asc' },
    }),
    prisma.campaignDailyMetric.findMany({
      where: { AND: [{ date: { gte: prevStartStr, lte: prevEndStr } }, { campaign: { account: accFilter } }] },
      orderBy: { date: 'asc' },
    }),
    prisma.campaign.findMany({
      where: { account: accFilter },
      take: 12, orderBy: { lastUpdatedAt: 'desc' },
      include: { account: { select: { cid: true, accountName: true, currency: true, assignedEmployee: { select: { name: true } }, project: { select: { name: true } } } } },
    }),
  ]));

  const dataMap: Record<string, unknown> = {};
  widgetResults.forEach(([id, data]) => { if (data !== null) dataMap[id] = data; });

  const grouped = new Map<string, { date: string; clicks: number; impressions: number; cost: number; prevClicks: number; prevImpressions: number; prevCost: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(); d.setDate(d.getDate() - (days - 1 - i));
    grouped.set(isoDate(d), { date: isoDate(d), clicks: 0, impressions: 0, cost: 0, prevClicks: 0, prevImpressions: 0, prevCost: 0 });
  }
  for (const m of metrics) {
    const prev = grouped.get(m.date); if (!prev) continue;
    grouped.set(m.date, { ...prev, clicks: prev.clicks + (m.clicks || 0), impressions: prev.impressions + (m.impressions || 0), cost: prev.cost + Number(m.cost ?? 0) });
  }
  if (compare) {
    const prevByOffset = new Map<number, { clicks: number; impressions: number; cost: number }>();
    for (const m of metricsPrev) {
      const offset = Math.floor((new Date(m.date).getTime() - new Date(prevStartStr).getTime()) / 86400000);
      const prev = prevByOffset.get(offset) || { clicks: 0, impressions: 0, cost: 0 };
      prevByOffset.set(offset, { clicks: prev.clicks + (m.clicks || 0), impressions: prev.impressions + (m.impressions || 0), cost: prev.cost + Number(m.cost ?? 0) });
    }
    let i = 0;
    for (const [date, row] of grouped) {
      const prev = prevByOffset.get(i++) || { clicks: 0, impressions: 0, cost: 0 };
      grouped.set(date, { ...row, prevClicks: prev.clicks, prevImpressions: prev.impressions, prevCost: prev.cost });
    }
  }
  const series = [...grouped.values()];

  return (
    <div>
      <DashboardGrid initialLayout={layout} dataMap={dataMap} />

      <div className="mt-8">
        <div className="mb-3">
          <h2 className="text-lg font-semibold">Trend nâng cao</h2>
          <p className="muted text-xs">Range {startStr} → {endStr} · {days} ngày qua {compare && '(so sánh với period trước)'}</p>
        </div>
        <DashboardFilter rangeKey={rangeKey} compare={compare} />
        <div className="card p-5 mt-4">
          <div className="font-semibold mb-3 text-sm">Clicks vs Impressions · {compare ? `${days}d qua (solid) vs ${days}d trước (dashed)` : `${days}d qua`}</div>
          <TrendChart data={series} showCompare={compare} />
        </div>
      </div>

      <div className="mt-6 card overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="font-semibold">Campaign monitoring — 12 gần nhất</div>
          <a href="/campaigns" className="text-xs muted hover:underline">Xem tất cả →</a>
        </div>
        <div className="lp-table-wrap">
          <table className="lp-table">
            <thead>
              <tr><th>Status</th><th>Campaign</th><th>CID</th><th>Cost</th><th>Clicks</th><th>CTR</th><th>Project</th><th>Employee</th><th>Updated</th></tr>
            </thead>
            <tbody>
              {monitoring.map((c) => (
                <tr key={c.id}>
                  <td><Badge status={c.status} /></td>
                  <td className="font-medium">{c.campaignName}</td>
                  <td className="font-mono text-xs muted">{c.account.cid}</td>
                  <td className="font-mono">{fmtMoney(c.cost, c.currency || c.account.currency)}</td>
                  <td className="font-mono">{fmtNumber(c.clicks)}</td>
                  <td className="font-mono">{fmtPct(c.ctr)}</td>
                  <td>{c.account.project?.name || '—'}</td>
                  <td>{c.account.assignedEmployee?.name || '—'}</td>
                  <td className="text-xs muted">{relTime(c.lastUpdatedAt)}</td>
                </tr>
              ))}
              {monitoring.length === 0 && <tr><td colSpan={9} className="text-center muted py-8">Chưa có campaign — chạy seed hoặc bật Lucky Player extension</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
