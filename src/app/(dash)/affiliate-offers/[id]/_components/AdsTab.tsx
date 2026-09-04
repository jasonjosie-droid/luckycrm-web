// IA/N1b-2 (2026-08-12) · Tab 3 · Ads
//
// §4.5 hàng 3 + §4.4 (bảng campaign per-offer):
//   · Khối ref con (list child offers + placeholder "＋ Thêm ref")
//   · Hộp thoại giao ref (assignedEmployeeId — vá lời hứa treo
//     campaigns/overview/page.tsx:1054). v1 = placeholder button, N1a mở thật.
//   · Bảng campaign của CID thuộc offer — luật §4.4:
//     - dùng latestMetricPerCampaign (CẤM SUM chéo ngày)
//     - GIỮ đủ 12 cột (guard f canh)
//     - Nút "Export CSV" → /api/export/campaigns (luật 22 — bê nguyên nút
//       không mất entry-point)
//     - KHÔNG hiện hoa hồng · per-click null → '—' KHÔNG '0'

import { prisma } from '@/lib/db';
import type { Session } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter } from '@/lib/access';
import { latestMetricPerCampaign } from '@/lib/analytics/campaign-metric-latest';
import { num } from '@/lib/dashboard/compute-metrics';
import { fmtCount } from '@/components/cockpit/CockpitPrimitives';
import { Icon } from '@/components/shell/icons';
import { AssignEmployeeButton } from './AssignEmployeeButton';

export type AdsTabProps = {
  offerId: number;
  workspaceIds: number[];
  session: Session;
  canManageOffer: boolean;
};

type CampaignRowFull = {
  id: number;
  campaignName: string;
  status: string | null;
  cid: string;
  accountName: string | null;
  currency: string | null;
  budgetAmount: number | null;
  clicks: number | null;
  impressions: number | null;
  ctr: number | null;
  cpcNative: number | null;
  costCumulative: number | null;
  employeeName: string | null;
  updatedAt: Date | null;
};

async function loadCampaignsFull(
  offerId: number,
  session: Session,
): Promise<CampaignRowFull[]> {
  // Account trong workspace scope + gán offer (parent hoặc ref con).
  const accFilter = await visibleAccountsFilter(session);
  const accs = await prisma.googleAdsAccount.findMany({
    where: {
      ...accFilter,
      OR: [
        { affiliateOfferId: offerId },
        { affiliateOffer: { parentOfferId: offerId } },
      ],
    },
    select: {
      id: true,
      cid: true,
      accountName: true,
      currency: true,
      assignedEmployee: { select: { name: true } },
    },
  });
  const accById = new Map(accs.map((a) => [a.id, a]));
  const accountIds = accs.map((a) => a.id);
  if (accountIds.length === 0) return [];

  // Song song: Campaign metadata + latest-per-campaign metric.
  // [HARD] §4.4: dùng latestMetricPerCampaign (CẤM SUM chéo ngày —
  // campaign-daily-metric-is-snapshot).
  const [campaigns, metricRowsRaw] = await Promise.all([
    prisma.campaign.findMany({
      where: { accountId: { in: accountIds } },
      select: {
        id: true,
        accountId: true,
        campaignName: true,
        status: true,
        budgetAmount: true,
        currency: true,
        lastUpdatedAt: true,
      },
      orderBy: { lastUpdatedAt: 'desc' },
      take: 500,
    }),
    prisma.campaignDailyMetric.findMany({
      where: { campaign: { accountId: { in: accountIds } } },
      select: { campaignId: true, date: true, cost: true, clicks: true, impressions: true },
      take: 20_000,
    }),
  ]);
  const latest = latestMetricPerCampaign(metricRowsRaw, (r) => r.campaignId);
  const byCampaign = new Map<number, (typeof latest)[number]>();
  for (const m of latest) byCampaign.set(m.campaignId, m);

  return campaigns.map((c) => {
    const acc = accById.get(c.accountId);
    const m = byCampaign.get(c.id);
    // [HARD] null-preserving (CANON §4b): "—" khi không có metric, KHÔNG bịa 0.
    const clicks = m?.clicks ?? null;
    const impressions = m?.impressions ?? null;
    const costCumulative = m ? num(m.cost) : null;
    const ctr = clicks != null && impressions != null && impressions > 0
      ? (clicks / impressions) * 100
      : null;
    const cpcNative = clicks != null && clicks > 0 && costCumulative != null
      ? costCumulative / clicks
      : null;
    const budgetAmount = c.budgetAmount != null ? num(c.budgetAmount) : null;
    return {
      id: c.id,
      campaignName: c.campaignName,
      status: c.status,
      cid: acc?.cid ?? '—',
      accountName: acc?.accountName ?? null,
      currency: c.currency ?? acc?.currency ?? null,
      budgetAmount,
      clicks,
      impressions,
      ctr,
      cpcNative,
      costCumulative,
      employeeName: acc?.assignedEmployee?.name ?? null,
      updatedAt: c.lastUpdatedAt ?? null,
    };
  });
}

function fmtNative(n: number | null, ccy: string | null): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${ccy ? ccy + ' ' : ''}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function fmtPct2(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(2)}%`;
}

function fmtDateRel(d: Date | null): string {
  if (!d) return '—';
  return d.toISOString().slice(0, 10);
}

export async function AdsTab({ offerId, workspaceIds: _workspaceIds, session, canManageOffer }: AdsTabProps) {
  void _workspaceIds;

  // Khối ref con (child offers).
  const refs = await prisma.affiliateOffer.findMany({
    where: { parentOfferId: offerId },
    select: {
      id: true,
      refCode: true,
      landingDomain: true,
      assignedEmployeeId: true,
      assignedEmployee: { select: { name: true } },
      _count: { select: { assignedAccounts: true } },
    },
    orderBy: { refCode: 'asc' },
  });

  // [HARD] IA/N1b-4 · nạp employees 1 LẦN ngoài vòng map (CẤM N+1 trong
  // refs.map). AssignEmployeeButton client nhận qua PROPS, không tự query.
  // Gate `canManageOffer` — STAFF không dựng nút, KHÔNG tốn query.
  const employees = canManageOffer
    ? await prisma.employee.findMany({
        where: await visibleEmployeesFilter(session),
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      })
    : [];

  const campaigns = await loadCampaignsFull(offerId, session);

  return (
    <div className="space-y-4">
      {/* Khối ref con */}
      <section className="rounded-box border border-decorative bg-surface-panel">
        <header className="px-4 py-3 border-b border-decorative flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-semibold text-primary">
            Ref con · <span className="text-secondary font-normal">{refs.length}</span>
          </h2>
          <button
            type="button"
            className="lp-btn"
            style={{ padding: '4px 10px', fontSize: 12 }}
            disabled
            title="N1a V1b sẽ mở form thêm ref (nợ có địa chỉ)"
          >
            ＋ Thêm ref
          </button>
        </header>
        {refs.length === 0 ? (
          <div className="px-4 py-6 text-center text-secondary text-sm">
            Chưa có ref con. Tạo ref để nhóm CID theo landing URL.
          </div>
        ) : (
          <ul className="divide-y divide-decorative">
            {refs.map((r) => (
              <li key={r.id} className="px-4 py-2.5 flex items-center gap-3 flex-wrap text-sm">
                <span className="font-mono text-primary">
                  {r.refCode ? `?via=${r.refCode}` : `ref#${r.id}`}
                </span>
                {r.landingDomain && (
                  <span className="text-secondary text-xs">{r.landingDomain}</span>
                )}
                <span className="text-secondary text-xs">
                  <b className="text-primary">{r._count.assignedAccounts}</b> CID
                </span>
                <span className="ml-auto flex items-center gap-2">
                  {canManageOffer ? (
                    <AssignEmployeeButton
                      offerId={r.id}
                      currentEmployeeId={r.assignedEmployeeId}
                      currentEmployeeName={r.assignedEmployee?.name}
                      employees={employees}
                    />
                  ) : (
                    <span className="text-xs text-secondary">
                      {r.assignedEmployee?.name ? (
                        <>Giao <b className="text-primary">{r.assignedEmployee.name}</b></>
                      ) : (
                        'chưa giao'
                      )}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Bảng campaign · 12 cột · Export CSV */}
      <section className="rounded-box border border-decorative bg-surface-panel overflow-hidden">
        <header className="px-4 py-3 border-b border-decorative flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold text-primary">
              Campaigns · <span className="text-secondary font-normal">{campaigns.length}</span>
            </h2>
            <div className="text-xs text-secondary mt-0.5">
              Chi tiêu đọc <code>latestMetricPerCampaign</code> · KHÔNG SUM chéo ngày · KHÔNG hoa hồng ở cấp campaign.
            </div>
          </div>
          {/* [HARD] luật 22 · Export CSV bê nguyên từ /campaigns/page.tsx:25 */}
          <a
            href="/api/export/campaigns"
            className="lp-btn"
            style={{ padding: '4px 10px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <Icon name="download" size={12} /> Export CSV
          </a>
        </header>
        <div className="overflow-x-auto">
          <table className="lp-table w-full text-sm">
            <thead>
              <tr className="bg-surface-raised text-secondary text-xs uppercase tracking-wide">
                <th className="text-left px-3 py-2 font-medium">Status</th>
                <th className="text-left px-3 py-2 font-medium">Campaign</th>
                <th className="text-left px-3 py-2 font-medium">CID</th>
                <th className="text-left px-3 py-2 font-medium">Account</th>
                <th className="text-right px-3 py-2 font-medium">Budget</th>
                <th className="text-right px-3 py-2 font-medium">Clicks</th>
                <th className="text-right px-3 py-2 font-medium">Impr.</th>
                <th className="text-right px-3 py-2 font-medium">CTR</th>
                <th className="text-right px-3 py-2 font-medium">CPC</th>
                <th className="text-right px-3 py-2 font-medium">Cost</th>
                <th className="text-left px-3 py-2 font-medium">Employee</th>
                <th className="text-left px-3 py-2 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={12} className="text-center text-secondary py-8">
                    Không có campaign gán vào offer này.
                  </td>
                </tr>
              ) : (
                campaigns.map((c) => (
                  <tr key={c.id} className="border-t border-subtle hover:bg-surface-raised">
                    <td className="px-3 py-2 text-xs text-secondary">{c.status ?? '—'}</td>
                    <td className="px-3 py-2 font-medium text-primary">{c.campaignName}</td>
                    <td className="px-3 py-2 font-mono text-xs text-secondary">{c.cid}</td>
                    <td className="px-3 py-2 text-secondary text-xs">{c.accountName ?? '—'}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">
                      {fmtNative(c.budgetAmount, c.currency)}
                    </td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">{fmtCount(c.clicks)}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">{fmtCount(c.impressions)}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">{fmtPct2(c.ctr)}</td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">
                      {/* per-click null → '—' KHÔNG '0' (ràng buộc cockpit-D #5 · §4.4) */}
                      {c.cpcNative != null
                        ? `${c.currency ? c.currency + ' ' : ''}${c.cpcNative.toFixed(2)}`
                        : '—'}
                    </td>
                    <td className="px-3 py-2 font-mono text-right tabular-nums">
                      {fmtNative(c.costCumulative, c.currency)}
                    </td>
                    <td className="px-3 py-2 text-secondary text-xs">{c.employeeName ?? '—'}</td>
                    <td className="px-3 py-2 text-secondary text-xs">{fmtDateRel(c.updatedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
