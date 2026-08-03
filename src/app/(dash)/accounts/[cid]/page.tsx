import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import Badge from '@/components/Badge';
import AccountEditor from './AccountEditor';
import AiInsightPanel from './AiInsightPanel';
import RawPayloadCard from './RawPayloadCard';
import AutoStats from '@/components/AutoStats';
import MoneyStat from '@/components/MoneyStat';
import BillingSnapshotTable from './BillingSnapshotTable';
import { SpendTrendChart, ClicksImpressionsChart, BillingHistoryChart, CampaignCostBarChart } from '@/components/CidCharts';
import { fmtMoney, fmtNumber, fmtPct, relTime } from '@/lib/format';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter, visibleProjectsFilter } from '@/lib/access';
import { serialize } from '@/lib/prisma-serialized';
import { recordProbe } from '@/lib/access-alert';

export const dynamic = 'force-dynamic';

export default async function AccountDetail({ params }: { params: Promise<{ cid: string }> }) {
  const session = await requireSession();
  const { cid } = await params;
  // P-C (2026-08-02): fetch keyed by cid AND the full visibility filter (workspace
  // membership + role + ownership). Not-visible → notFound(), preventing CID
  // enumeration + the cookie-spoof hole in the old raw-cookie check. SYSTEM
  // filter resolves to {} → sees any cid.
  const [accFilter, projFilter, empFilter] = await Promise.all([
    visibleAccountsFilter(session),
    visibleProjectsFilter(session),
    visibleEmployeesFilter(session),
  ]);
  const [account, projects, employees] = await Promise.all([
    prisma.googleAdsAccount.findFirst({
      where: { AND: [{ cid }, accFilter] },
      include: {
        loginEmail: true, project: true, assignedEmployee: true,
        campaigns: { orderBy: { lastUpdatedAt: 'desc' } },
        billingSnapshots: { orderBy: { capturedAt: 'desc' }, take: 24 },
      },
    }),
    // go-live-3f X4: scope dropdown project/employee to active workspace (leak fix).
    prisma.project.findMany({ where: { AND: [projFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true, code: true }, orderBy: { code: 'asc' } }),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  if (!account) {
    // P-E: distinguish a probe (a real CID the caller can't see) from a nonexistent CID.
    // A raw (unscoped) count here is intentional — this page sets no ALS scope, so it
    // reports existence across all workspaces. Only a hit → access alert. SYSTEM never
    // reaches this branch for a real CID (its filter resolves to {}).
    const exists = await prisma.googleAdsAccount.count({ where: { cid } });
    if (exists > 0) await recordProbe(session, { kind: 'CID_PROBE', target: cid });
    notFound();
  }

  const since = new Date(); since.setDate(since.getDate() - 30);
  const dailyMetrics = await prisma.campaignDailyMetric.findMany({
    where: { date: { gte: since.toISOString().slice(0, 10) }, campaign: { accountId: account.id } },
    orderBy: { date: 'asc' },
  });
  const metricByDate = new Map<string, { date: string; clicks: number; impressions: number; cost: number }>();
  for (const m of dailyMetrics) {
    const prev = metricByDate.get(m.date) || { date: m.date, clicks: 0, impressions: 0, cost: 0 };
    metricByDate.set(m.date, { date: m.date, clicks: prev.clicks + (m.clicks || 0), impressions: prev.impressions + (m.impressions || 0), cost: prev.cost + Number(m.cost ?? 0) });
  }
  const series = [...metricByDate.values()];
  const billingSeries = account.billingSnapshots
    .slice()
    .reverse()
    .map((s) => ({
      capturedAt: s.capturedAt.toISOString(),
      balanceAmount: s.balanceAmount,
      currentThresholdAmount: s.currentThresholdAmount,
      totalSpendAmount: s.totalSpendAmount,
      // AU4 (2026-08-02) — USD-frozen columns for currency mode chart swap.
      balanceAmountUsd: s.balanceAmountUsd,
      totalSpendAmountUsd: s.totalSpendAmountUsd,
      convRateUsd: s.convRateUsd,
    }));

  return (
    <div>
      <div className="muted text-xs mb-1">Accounts › {account.cid}</div>
      <div className="flex items-center gap-3 mb-1 flex-wrap">
        <h1 className="text-2xl font-bold">{account.accountName || '(no name)'}</h1>
        <Badge status={account.computedStatus} />
        {account.isManager && (
          <span className="text-xs" style={{ background: '#7c3aed', color: '#fff', padding: '2px 8px', borderRadius: 4 }}>MCC · Manager</span>
        )}
        {(account.alertsTotal || 0) > 0 && (
          <span className="text-xs" style={{ background: '#dc2626', color: '#fff', padding: '2px 8px', borderRadius: 4 }}>
            {account.alertsTotal} alert{(account.alertsTotal || 0) > 1 ? 's' : ''}
          </span>
        )}
      </div>
      <p className="muted text-sm mb-1 font-mono">{account.cid} · {account.loginEmail?.loginEmail || '—'}</p>
      {account.businessName && <p className="muted text-sm mb-6">{account.businessName}{account.country ? ` · ${account.country}` : ''}</p>}
      {!account.businessName && <div className="mb-6" />}

      {/* v1.0.114 — Auto-render mọi field từ extRaw dựa trên field-registry.
         Grouped by category (Identity/Money/Metrics/Billing/Meta/Complex).
         Field ext gửi mới → tự động hiện. Field chưa vào registry → warn. */}
      <AutoStats
        extRaw={account.extRaw as Record<string, unknown> | null}
        typed={account as unknown as Record<string, unknown>}
        currency={account.currency}
      />

      {/* Bổ sung typed-only fields không có trong extRaw.
         AU3 (2026-08-02) — money fields dùng MoneyStat để respect currency mode toggle. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MoneyStat label="Total spend (lifetime)" native={account.totalSpendAmount} usd={account.spendTotalUsd} nativeCurrency={account.currency} sub="typed only" />
        <MoneyStat label="Hidden limit"           native={account.hiddenLimitAmount} nativeCurrency={account.currency} sub="typed only (no USD)" />
        <Stat label="Billing date"           value={account.billingDate || '—'} sub={account.billingRemainingDays != null ? `${account.billingRemainingDays} ngày nữa` : 'typed only'} />
        <Stat label="Payment status"         value={account.paymentStatus || '—'} accent={account.paymentStatus === 'PAYMENT_ISSUE' ? 'red' : 'green'} sub="typed only" />
        <Stat label="Permission"             value={account.permissionLevel || '—'} sub="typed only" />
        <Stat label="Project"                value={account.project?.name || '—'} sub="LKCRM assign" />
        <Stat label="Employee"               value={account.assignedEmployee?.name || '—'} sub="LKCRM assign" />
      </div>

      <div className="card overflow-hidden mb-6">
        <div className="px-5 py-4 font-semibold" style={{ borderBottom: '1px solid var(--border)' }}>Campaigns ({account.campaigns.length})</div>
        <table className="lp-table">
          <thead>
            <tr><th>Status</th><th>Campaign</th><th>Budget</th><th>Clicks</th><th>Impr.</th><th>CTR</th><th>CPC</th><th>Cost</th><th>Updated</th></tr>
          </thead>
          <tbody>
            {account.campaigns.map((c) => (
              <tr key={c.id}>
                <td><Badge status={c.status} /></td>
                <td className="font-medium">{c.campaignName}</td>
                <td className="font-mono">{fmtMoney(c.budgetAmount, c.currency)}</td>
                <td className="font-mono">{fmtNumber(c.clicks)}</td>
                <td className="font-mono">{fmtNumber(c.impressions)}</td>
                <td className="font-mono">{fmtPct(c.ctr)}</td>
                <td className="font-mono">{fmtMoney(c.avgCpc, c.currency)}</td>
                <td className="font-mono">{fmtMoney(c.cost, c.currency)}</td>
                <td className="text-xs muted">{relTime(c.lastUpdatedAt)}</td>
              </tr>
            ))}
            {account.campaigns.length === 0 && <tr><td colSpan={9} className="text-center muted py-6">Chưa có campaign.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
        <div className="card p-5">
          <div className="font-semibold mb-2">Spend 30 ngày qua</div>
          <SpendTrendChart data={series} />
        </div>
        <div className="card p-5">
          <div className="font-semibold mb-2">Clicks vs Impressions</div>
          <ClicksImpressionsChart data={series} />
        </div>
        <div className="card p-5">
          <div className="font-semibold mb-2">Billing history (Balance / Threshold / Spend)</div>
          <BillingHistoryChart data={billingSeries} />
        </div>
        <div className="card p-5">
          <div className="font-semibold mb-2">Top 10 campaign theo cost</div>
          <CampaignCostBarChart campaigns={serialize(account.campaigns)} />
        </div>
      </div>

      <AccountEditor
        cid={account.cid}
        initialProjectId={account.projectId}
        initialEmployeeId={account.assignedEmployeeId}
        initialNote={account.note}
        projects={projects}
        employees={employees}
        canWrite={await hasWsRole(session, 'MEMBER')}
      />

      <AiInsightPanel cid={account.cid} canWrite={await hasWsRole(session, 'MEMBER')} />

      <RawPayloadCard
        extRaw={account.extRaw}
        extRawVersion={account.extRawVersion}
        extRawAt={account.extRawAt ? account.extRawAt.toISOString() : null}
      />

      {/* AU4 (2026-08-02) — snapshot table respects currency mode via BillingSnapshotTable client. */}
      <BillingSnapshotTable snapshots={account.billingSnapshots} nativeCurrency={account.currency} />
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: 'green' | 'red' }) {
  const color = accent === 'green' ? '#16a34a' : accent === 'red' ? '#dc2626' : undefined;
  return (
    <div className="card px-4 py-3">
      <div className="muted text-xs uppercase tracking-wide">{label}</div>
      <div className="text-base font-semibold mt-1 font-mono" style={{ color }}>{value}</div>
      {sub && <div className="muted text-xs mt-0.5">{sub}</div>}
    </div>
  );
}

function DomainsList({ label, json, isUrl }: { label: string; json: string; isUrl?: boolean }) {
  let items: string[] = [];
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) items = parsed.slice(0, 20);
  } catch { /* fallthrough */ }
  if (items.length === 0) return null;
  return (
    <div>
      <span className="muted uppercase text-xs">{label}: </span>
      <div className="flex flex-wrap gap-1 mt-1">
        {items.map((it, i) => {
          const href = isUrl ? it : `https://${it}/`;
          const display = isUrl ? (() => { try { return new URL(it).hostname; } catch { return it; } })() : it;
          return (
            <a key={i} href={href} target="_blank" rel="noreferrer"
              className="text-xs hover:underline"
              style={{ background: 'var(--surface)', padding: '2px 6px', borderRadius: 4, border: '1px solid var(--border)' }}
              title={it}>
              {display}
            </a>
          );
        })}
      </div>
    </div>
  );
}
