import { notFound } from 'next/navigation';
import { prisma } from '@/lib/db';
import Badge from '@/components/Badge';
import AccountEditor from './AccountEditor';
import AiInsightPanel from './AiInsightPanel';
import RawPayloadCard from './RawPayloadCard';
import { SpendTrendChart, ClicksImpressionsChart, BillingHistoryChart, CampaignCostBarChart } from '@/components/CidCharts';
import { fmtMoney, fmtNumber, fmtPct, fmtDateTime, relTime } from '@/lib/format';
import { requireSession, canWrite } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AccountDetail({ params }: { params: Promise<{ cid: string }> }) {
  const session = await requireSession();
  const { cid } = await params;
  const [account, projects, employees] = await Promise.all([
    prisma.googleAdsAccount.findUnique({
      where: { cid },
      include: {
        loginEmail: true, project: true, assignedEmployee: true,
        campaigns: { orderBy: { lastUpdatedAt: 'desc' } },
        billingSnapshots: { orderBy: { capturedAt: 'desc' }, take: 24 },
      },
    }),
    prisma.project.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true, code: true }, orderBy: { code: 'asc' } }),
    prisma.employee.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  if (!account) notFound();

  const since = new Date(); since.setDate(since.getDate() - 30);
  const dailyMetrics = await prisma.campaignDailyMetric.findMany({
    where: { date: { gte: since.toISOString().slice(0, 10) }, campaign: { accountId: account.id } },
    orderBy: { date: 'asc' },
  });
  const metricByDate = new Map<string, { date: string; clicks: number; impressions: number; cost: number }>();
  for (const m of dailyMetrics) {
    const prev = metricByDate.get(m.date) || { date: m.date, clicks: 0, impressions: 0, cost: 0 };
    metricByDate.set(m.date, { date: m.date, clicks: prev.clicks + (m.clicks || 0), impressions: prev.impressions + (m.impressions || 0), cost: prev.cost + (m.cost || 0) });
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="Balance"      value={fmtMoney(account.balanceAmount, account.currency)} accent={(account.balanceAmount || 0) > 0 ? 'green' : 'red'} />
        <Stat label="Threshold"    value={fmtMoney(account.currentThresholdAmount, account.currency)} />
        <Stat label="Hidden limit" value={fmtMoney(account.hiddenLimitAmount, account.currency)} />
        <Stat label="Total spend"  value={fmtMoney(account.totalSpendAmount, account.currency)} />
        <Stat label="Currency"     value={account.currency || '—'} />
        <Stat label="Timezone"     value={account.timezone || '—'} />
        <Stat label="Country"      value={account.country || '—'} />
        <Stat label="Permission"   value={account.permissionLevel || '—'} />
        <Stat label="Card"         value={account.paymentMethodType ? `${account.paymentMethodType} •••• ${account.paymentMethodLast4 || ''}` : '—'} />
        <Stat label="Billing date" value={account.billingDate || '—'} sub={account.billingRemainingDays != null ? `${account.billingRemainingDays} ngày nữa` : undefined} />
        <Stat label="Payment status" value={account.paymentStatus || '—'} accent={account.paymentStatus === 'PAYMENT_ISSUE' ? 'red' : 'green'} />
        <Stat label="Project"      value={account.project?.name || '—'} />
        <Stat label="Employee"     value={account.assignedEmployee?.name || '—'} />
        {account.startingBalance != null && <Stat label="Starting balance" value={fmtMoney(account.startingBalance, account.currency)} sub={account.periodYear ? `Kỳ ${String(account.periodMonth || '?').padStart(2, '0')}/${account.periodYear}` : undefined} />}
        {account.spendTotal != null && <Stat label="Period spend" value={fmtMoney(account.spendTotal, account.currency)} sub={account.periodYear ? `${account.periodYear}-${String(account.periodMonth || '?').padStart(2, '0')}` : undefined} />}
        {account.adjustmentTotal != null && <Stat label="Adjustments" value={fmtMoney(account.adjustmentTotal, account.currency)} />}
        {account.paymentsTotal != null && <Stat label="Payments total" value={fmtMoney(account.paymentsTotal, account.currency)} accent="green" />}
        {account.feesTotal != null && <Stat label="Fees" value={fmtMoney(account.feesTotal, account.currency)} />}
      </div>

      {(account.uniqueDomains || account.finalUrls || account.advertisingDomain || account.currentCampaignName) && (
        <div className="card p-4 mb-6">
          <div className="font-semibold mb-3">Landing / Ad targeting</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            {account.currentCampaignName && (
              <div><span className="muted uppercase text-xs">Current campaign: </span><span className="font-medium">{account.currentCampaignName}</span></div>
            )}
            {account.advertisingDomain && (
              <div>
                <span className="muted uppercase text-xs">Primary domain: </span>
                <a href={`https://${account.advertisingDomain}/`} target="_blank" rel="noreferrer" className="font-medium hover:underline">{account.advertisingDomain}</a>
              </div>
            )}
            {account.uniqueDomains && <DomainsList label="Unique domains" json={account.uniqueDomains} />}
            {account.finalUrls && <DomainsList label="Final URLs" json={account.finalUrls} isUrl />}
          </div>
        </div>
      )}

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
          <CampaignCostBarChart campaigns={account.campaigns} />
        </div>
      </div>

      <AccountEditor
        cid={account.cid}
        initialProjectId={account.projectId}
        initialEmployeeId={account.assignedEmployeeId}
        initialNote={account.note}
        projects={projects}
        employees={employees}
        canWrite={canWrite(session.role)}
      />

      <AiInsightPanel cid={account.cid} canWrite={canWrite(session.role)} />

      <RawPayloadCard
        extRaw={account.extRaw}
        extRawVersion={account.extRawVersion}
        extRawAt={account.extRawAt ? account.extRawAt.toISOString() : null}
      />

      <div className="card overflow-hidden mt-6">
        <div className="px-5 py-4 font-semibold" style={{ borderBottom: '1px solid var(--border)' }}>Billing snapshots gần nhất</div>
        <table className="lp-table">
          <thead><tr><th>Captured</th><th>Balance</th><th>Threshold</th><th>Total spend</th><th>Card</th><th>Payment</th></tr></thead>
          <tbody>
            {account.billingSnapshots.map((b) => (
              <tr key={b.id}>
                <td className="text-xs muted">{fmtDateTime(b.capturedAt)}</td>
                <td className="font-mono">{fmtMoney(b.balanceAmount, account.currency)}</td>
                <td className="font-mono">{fmtMoney(b.currentThresholdAmount, account.currency)}</td>
                <td className="font-mono">{fmtMoney(b.totalSpendAmount, account.currency)}</td>
                <td className="text-xs">{b.paymentMethodType ? `${b.paymentMethodType} •••• ${b.paymentMethodLast4}` : '—'}</td>
                <td><Badge status={b.paymentStatus} /></td>
              </tr>
            ))}
            {account.billingSnapshots.length === 0 && <tr><td colSpan={6} className="text-center muted py-6">Chưa có snapshot.</td></tr>}
          </tbody>
        </table>
      </div>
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
