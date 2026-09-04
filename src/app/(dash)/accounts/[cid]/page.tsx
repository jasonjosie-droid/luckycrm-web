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
import { visibleAccountsFilter, visibleEmployeesFilter } from '@/lib/access';
import { serialize } from '@/lib/prisma-serialized';
import { recordProbe } from '@/lib/access-alert';
import ExplainButton from '@/components/ExplainButton';
import { MONEY_LABELS } from '@/lib/field-registry';

export const dynamic = 'force-dynamic';

export default async function AccountDetail({
  params,
  searchParams,
}: {
  params: Promise<{ cid: string }>;
  searchParams?: Promise<{ snapshots?: string }>;
}) {
  const session = await requireSession();
  const { cid } = await params;
  // HF-SNAPSHOT-DEDUPE (D140 luật 3 · D141 việc 4) — bảng snapshot hiện
  // 10 lần THAY ĐỔI gần nhất (không phải 10 lần sync — sync 169x/CID/phiên
  // trước dedupe đẻ 169 dòng trùng, sau dedupe chỉ tạo dòng khi giá trị đổi).
  // Query `?snapshots=all` bật xem tất cả (không paginate — 109 bộ giá trị
  // thật per CID · giới hạn an toàn 500 dòng phòng CID nào có nhiều biến động).
  const sp = (await searchParams) ?? {};
  const showAllSnapshots = sp.snapshots === 'all';
  const snapshotsTake = showAllSnapshots ? 500 : 10;
  // P-C (2026-08-02): fetch keyed by cid AND the full visibility filter (workspace
  // membership + role + ownership). Not-visible → notFound(), preventing CID
  // enumeration + the cookie-spoof hole in the old raw-cookie check. SYSTEM
  // filter resolves to {} → sees any cid.
  const [accFilter, empFilter] = await Promise.all([
    visibleAccountsFilter(session),
    visibleEmployeesFilter(session),
  ]);
  const [account, employees] = await Promise.all([
    prisma.googleAdsAccount.findFirst({
      where: { AND: [{ cid }, accFilter] },
      include: {
        loginEmail: true, assignedEmployee: true,
        campaigns: { orderBy: { lastUpdatedAt: 'desc' } },
        billingSnapshots: { orderBy: { capturedAt: 'desc' }, take: snapshotsTake },
      },
    }),
    // go-live-3f X4: scope employee dropdown to active workspace (leak fix).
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
  // L1 fix (2026-08-03): hoist canWrite — was previously awaited twice inline
  // in JSX (once for AccountEditor, once for AiInsightPanel), issuing 2 identical
  // membership queries per page render.
  const canWrite = await hasWsRole(session, 'STAFF');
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
        <h1 className="text-2xl font-strong">{account.accountName || '(no name)'}</h1>
        <Badge status={account.computedStatus} />
        {account.isManager && (
          <span className="text-xs" style={{ background: 'var(--chart-series-8)', color: 'var(--text-on-solid)', padding: '2px 8px', borderRadius: 4 }}>MCC · Manager</span>
        )}
        {(account.alertsTotal || 0) > 0 && (
          <span className="text-xs" style={{ background: 'var(--badge-bad-bg)', color: 'var(--text-on-solid)', padding: '2px 8px', borderRadius: 4 }}>
            {account.alertsTotal} alert{(account.alertsTotal || 0) > 1 ? 's' : ''}
          </span>
        )}
        <div className="ml-auto"><ExplainButton topic="billing-canon" /></div>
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
        <Stat label="Employee"               value={account.assignedEmployee?.name || '—'} sub="LKCRM assign" />
      </div>

      {/* C5+C6 (2026-08-06 · CANON §4c) — 3 cột tiền + tile Chờ hoàn khi CID
          đang chờ hoàn tiền (CANCELLED/DEACTIVE + endingBalance âm).
          - Đã trả (gross) = paymentsGross · hạn mức thẻ VCC bị trừ thật
          - Đã hoàn        = paymentsRefunded · dòng tiền quay về
          - Thực trả       = paymentsTotal   · số ròng, đây là Total Pay
          Cả 3 null → MoneyStat/fmtMoney tự hiện "—" (không hiện 0). */}
      <PaymentsBreakdownSection
        gross={account.paymentsGross}
        grossUsd={account.paymentsGrossUsd}
        refunded={account.paymentsRefunded}
        refundedUsd={account.paymentsRefundedUsd}
        netPay={account.paymentsTotal}
        netPayUsd={account.paymentsTotalUsd}
        balanceAmountUsd={account.balanceAmountUsd}
        computedStatus={account.computedStatus}
        cancelledAt={account.cancelledAt}
        nativeCurrency={account.currency}
      />

      <div className="card overflow-hidden mb-6">
        <div className="px-5 py-4 font-semibold" style={{ borderBottom: '1px solid var(--border-decorative)' }}>Campaigns ({account.campaigns.length})</div>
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
        initialEmployeeId={account.assignedEmployeeId}
        initialNote={account.note}
        employees={employees}
        canWrite={canWrite}
      />

      <AiInsightPanel cid={account.cid} canWrite={canWrite} />

      <RawPayloadCard
        extRaw={account.extRaw}
        extRawVersion={account.extRawVersion}
        extRawAt={account.extRawAt ? account.extRawAt.toISOString() : null}
      />

      {/* AU4 (2026-08-02) — snapshot table respects currency mode via BillingSnapshotTable client. */}
      {/* HF-SNAPSHOT-DEDUPE (D140·D141) — hiện 10 lần THAY ĐỔI gần nhất; xem tất cả qua ?snapshots=all. */}
      <BillingSnapshotTable
        snapshots={account.billingSnapshots}
        nativeCurrency={account.currency}
        showingAll={showAllSnapshots}
        cid={account.cid}
      />
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: 'green' | 'red' }) {
  const color = accent === 'green' ? 'var(--badge-good-bg)' : accent === 'red' ? 'var(--badge-bad-bg)' : undefined;
  return (
    <div className="card px-4 py-3">
      <div className="muted text-xs uppercase tracking-wide">{label}</div>
      <div className="text-base font-semibold mt-1 font-mono" style={{ color }}>{value}</div>
      {sub && <div className="muted text-xs mt-0.5">{sub}</div>}
    </div>
  );
}

// C5+C6 (2026-08-06 · CANON §4c) · Payments breakdown + refund pending tile.
// RSC-friendly: pass primitives + Prisma Decimal (serialized via toNumber path
// in MoneyStat's toNum guard). Chờ hoàn = max(0, -balanceAmountUsd) chỉ khi
// computedStatus ∈ {CANCELLED, DEACTIVE}; Refund due ≥15 ngày kể từ cancelledAt.
function PaymentsBreakdownSection({
  gross, grossUsd,
  refunded, refundedUsd,
  netPay, netPayUsd,
  balanceAmountUsd,
  computedStatus,
  cancelledAt,
  nativeCurrency,
}: {
  gross: unknown;    grossUsd: unknown;
  refunded: unknown; refundedUsd: unknown;
  netPay: unknown;   netPayUsd: unknown;
  balanceAmountUsd: unknown;
  computedStatus: string | null;
  cancelledAt: Date | null;
  nativeCurrency: string | null;
}) {
  const isRefundStatus = computedStatus === 'CANCELLED' || computedStatus === 'DEACTIVE';
  const balUsd = balanceAmountUsd == null ? null : Number(balanceAmountUsd);
  const chờHoànUsd = (isRefundStatus && balUsd != null) ? Math.max(0, -balUsd) : null;
  const daysSinceCancel = cancelledAt != null
    ? Math.floor((Date.now() - cancelledAt.getTime()) / 86_400_000)
    : null;
  const refundDue = isRefundStatus && (chờHoànUsd ?? 0) > 0 && daysSinceCancel != null && daysSinceCancel >= 15;
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <MoneyStat label="Đã trả (gross)"   native={gross}    usd={grossUsd}    nativeCurrency={nativeCurrency} sub="hạn mức thẻ VCC bị trừ thật" />
        <MoneyStat label="Đã hoàn"          native={refunded} usd={refundedUsd} nativeCurrency={nativeCurrency} sub="tiền Google trả về" />
        <MoneyStat label="Thực trả (ròng)"  native={netPay}   usd={netPayUsd}   nativeCurrency={nativeCurrency} sub={`${MONEY_LABELS.totalPay.label} · gross − hoàn`} />
      </div>
      {isRefundStatus ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Stat
            label="Chờ hoàn (ước tính)"
            value={chờHoànUsd == null ? '—' : fmtMoney(chờHoànUsd, 'USD')}
            sub="max(0, −endingBalance) · Google chưa gửi 'Payment refunded'"
            accent={refundDue ? 'red' : undefined}
          />
          <Stat
            label="Ghi nhận huỷ từ"
            value={cancelledAt ? relTime(cancelledAt) : '—'}
            sub={cancelledAt
              ? `${daysSinceCancel} ngày · nhãn "ghi nhận huỷ", không phải ngày huỷ thật`
              : 'chưa có mẫu quan sát'}
          />
          <Stat
            label="Refund due (≥15 ngày)"
            value={refundDue ? 'quá hạn' : (isRefundStatus && (chờHoànUsd ?? 0) > 0 ? 'đang chờ' : '—')}
            sub={refundDue ? 'vào Google Ads kiểm tra thủ công' : 'chưa quá ngưỡng'}
            accent={refundDue ? 'red' : undefined}
          />
        </div>
      ) : null}
    </>
  );
}

// L5 fix (2026-08-03): DomainsList removed — dead code (zero call sites via
// grep), and contained the same latent href-injection pattern as C10 (raw
// non-scheme-checked URL into <a href>). Restore from git if ever needed.
