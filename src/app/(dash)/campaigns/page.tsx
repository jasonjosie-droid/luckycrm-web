import { prisma } from '@/lib/db';
import Badge from '@/components/Badge';
import { fmtMoney, fmtNumber, fmtPct, relTime } from '@/lib/format';
import { requireSession } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';
import { withWorkspaceScope } from '@/lib/ws-scope';

export const dynamic = 'force-dynamic';

export default async function CampaignsPage() {
  const session = await requireSession();
  const accFilter = await visibleAccountsFilter(session);
  // P-B.1: first activated path. Extension scopes Campaign reads to the active
  // workspace (via account relation); redundant with the manual account filter
  // above (defense-in-depth), so behaviour is unchanged if resolution is correct.
  const campaigns = await withWorkspaceScope(session, () => prisma.campaign.findMany({
    where: Object.keys(accFilter).length ? { account: accFilter } : {},
    orderBy: { lastUpdatedAt: 'desc' },
    include: { account: { select: { cid: true, accountName: true, currency: true, assignedEmployee: { select: { name: true } }, project: { select: { name: true } } } } },
  }));
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold">Campaigns</h1>
        <a href="/api/export/campaigns" className="lp-btn" style={{ height: 30, padding: '0 12px', fontSize: 12 }}>⬇ Export CSV</a>
      </div>
      <p className="muted text-sm mb-6">Toàn bộ campaign trên mọi CID.</p>
      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead>
            <tr><th>Status</th><th>Campaign</th><th>CID</th><th>Account</th><th>Budget</th><th>Clicks</th><th>Impr.</th><th>CTR</th><th>CPC</th><th>Cost</th><th>Project</th><th>Employee</th><th>Updated</th></tr>
          </thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td><Badge status={c.status} /></td>
                <td className="font-medium">{c.campaignName}</td>
                <td className="font-mono text-xs muted">{c.account.cid}</td>
                <td>{c.account.accountName || '—'}</td>
                <td className="font-mono">{fmtMoney(c.budgetAmount, c.currency)}</td>
                <td className="font-mono">{fmtNumber(c.clicks)}</td>
                <td className="font-mono">{fmtNumber(c.impressions)}</td>
                <td className="font-mono">{fmtPct(c.ctr)}</td>
                <td className="font-mono">{fmtMoney(c.avgCpc, c.currency)}</td>
                <td className="font-mono">{fmtMoney(c.cost, c.currency)}</td>
                <td>{c.account.project?.name || '—'}</td>
                <td>{c.account.assignedEmployee?.name || '—'}</td>
                <td className="text-xs muted">{relTime(c.lastUpdatedAt)}</td>
              </tr>
            ))}
            {campaigns.length === 0 && <tr><td colSpan={13} className="text-center muted py-8">Chưa có campaign.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
