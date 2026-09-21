// IA/N1b-2 (2026-08-12) · Tab 3 · Ads · K-AOD-δ (2026-09-14 · Master 3)
//
// §3.1 Affiliate Profile table (spec:507-546) · 7 th · rows = child offers (ref)
//   via existing parentOfferId filter (§3-REV-M3.2 · Path C · AdsTab data plumb
//   deferred to kỳ 5 K-CAMPAIGN-PAY). Money per ref via +1 fetchCockpitData
//   cached call (§6-VẾ vế ⑥ declared). STAFF cell = existing team[] employee
//   display (owner-join deferred).
// §3.2 Campaigns table (spec:548-621) · 14 th · latestMetricPerCampaign (§4.4 ·
//   [HARD] CẤM SUM chéo ngày). Per-campaign Total Pay/Bonus = '—' (D405 ·
//   kỳ 5 K-CAMPAIGN-PAY owner). GPM Profile + Profile Code + Link Ref added.
//   Export XLSX endpoint LIVE (D406 · K-EXPORT-XLSX kỳ 4 M1 · γ · 2026-09-20
//   · shared workbook helper at src/lib/export/xlsx-workbook.mjs).
// "+ Thêm ref" LIVE (§3-REV-M3.2 · POST /api/participations/[id]/links) via
//   AddRefLinkDialog client sibling (M3 authorized 14/09 · disclosure §Off-prompt).

import { prisma } from '@/lib/db';
import type { Session } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter } from '@/lib/access';
import { latestMetricPerCampaign } from '@/lib/analytics/campaign-metric-latest';
import { num } from '@/lib/dashboard/compute-metrics';
import { fmtCount } from '@/components/cockpit/CockpitPrimitives';
import { AssignEmployeeButton } from './AssignEmployeeButton';
import AddRefLinkDialog from './AddRefLinkDialog';
import { fetchCockpitData } from '@/lib/cockpit/fetch-data';
// D272 · label registry — money-aggregate labels come from ONE table (D203 GUARD
// chiều ngược · kt-label-registry L2). Never repeat the literal string here.
import { MONEY_LABELS } from '@/lib/field-registry';
// K-CAMPAIGN-PAY (kỳ 5 · D452) · per-campaign Total Pay/Bonus is real only for a
// CID's sole ENABLED campaign; never pro-rate (D405). Pure helper (src/lib · a
// pure value into this RSC, never from a 'use client' module · D451).
import { resolveCampaignPayByCampaign, bonusIsDash } from '@/lib/campaign-pay/resolve.mjs';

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
  refCode: string | null;
  refLinkCode: string | null;
  refLinkViaCode: string | null;
  gpmProfileLabel: string | null;
  currency: string | null;
  clicks: number | null;
  impressions: number | null;
  ctr: number | null;
  cpcNative: number | null;
  costCumulative: number | null;
  // K-CAMPAIGN-PAY (D452) · real per-CID money only for a sole-ENABLED campaign;
  // null ⇒ '—' (CID paid per-account, not per-campaign · D405). Never pro-rated.
  totalPayUsd: number | null;
  totalBonusUsd: number | null;
  employeeName: string | null;
  updatedAt: Date | null;
};

async function loadCampaignsFull(
  offerId: number,
  session: Session,
): Promise<CampaignRowFull[]> {
  // §3-REV-M3.3 · CID → Ref binding uses LEGACY GoogleAdsAccount.affiliateOfferId
  // (still populated at M2 · Path C · kỳ 5 K-CAMPAIGN-PAY owns the refLinkId
  // migration). CID → Link binding uses GoogleAdsAccount.refLinkId when non-null.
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
      currency: true,
      // K-CAMPAIGN-PAY (D452) · per-CID USD money frozen at sync — inherited by
      // the CID's sole ENABLED campaign only (resolveCampaignPayByCampaign).
      paymentsTotalUsd: true,
      netCostUsd: true,
      assignedEmployee: { select: { name: true } },
      affiliateOffer: { select: { refCode: true } },
      refLink: { select: { code: true, currentViaCode: true } },
      primaryGpmProfile: { select: { profileName: true } },
    },
  });
  const accById = new Map(accs.map((a) => [a.id, a]));
  const accountIds = accs.map((a) => a.id);
  if (accountIds.length === 0) return [];

  // Song song: Campaign metadata + latest-per-campaign metric.
  // [HARD] §4.4: latestMetricPerCampaign (CẤM SUM chéo ngày —
  // campaign-daily-metric-is-snapshot).
  const [campaigns, metricRowsRaw] = await Promise.all([
    prisma.campaign.findMany({
      where: { accountId: { in: accountIds } },
      select: {
        id: true,
        accountId: true,
        campaignName: true,
        status: true,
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

  // K-CAMPAIGN-PAY (D452) · resolve per-campaign Total Pay/Bonus. Real number
  // only on a CID's sole ENABLED campaign; ENABLED-count is taken from the SAME
  // loaded `campaigns` list (internal consistency with the rendered rows). Never
  // pro-rates (D405). PRESERVE null (D142 · X-13): an un-synced CID stays '—',
  // a genuinely synced 0 stays $0.00 — so num() is applied only to non-null.
  const moneyByAccount = new Map(
    accs.map((a) => [
      a.id,
      {
        netCostUsd: a.netCostUsd == null ? null : num(a.netCostUsd),
        paymentsTotalUsd: a.paymentsTotalUsd == null ? null : num(a.paymentsTotalUsd),
      },
    ]),
  );
  const payByCampaign = resolveCampaignPayByCampaign({ campaigns, moneyByAccount });

  return campaigns.map((c) => {
    const acc = accById.get(c.accountId);
    const m = byCampaign.get(c.id);
    const pay = payByCampaign.get(c.id) ?? { totalPayUsd: null, totalBonusUsd: null };
    const clicks = m?.clicks ?? null;
    const impressions = m?.impressions ?? null;
    const costCumulative = m ? num(m.cost) : null;
    const ctr = clicks != null && impressions != null && impressions > 0
      ? (clicks / impressions) * 100
      : null;
    const cpcNative = clicks != null && clicks > 0 && costCumulative != null
      ? costCumulative / clicks
      : null;
    return {
      id: c.id,
      campaignName: c.campaignName,
      status: c.status,
      cid: acc?.cid ?? '—',
      refCode: acc?.affiliateOffer?.refCode ?? null,
      refLinkCode: acc?.refLink?.code ?? null,
      refLinkViaCode: acc?.refLink?.currentViaCode ?? null,
      gpmProfileLabel: acc?.primaryGpmProfile?.profileName ?? null,
      currency: c.currency ?? acc?.currency ?? null,
      clicks,
      impressions,
      ctr,
      cpcNative,
      costCumulative,
      totalPayUsd: pay.totalPayUsd,
      totalBonusUsd: pay.totalBonusUsd,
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

function fmtUsdOrDash(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDateDMY(d: Date | null): string {
  if (!d) return '—';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yr = d.getUTCFullYear();
  return `${day}/${mo}/${yr}`;
}

export async function AdsTab({ offerId, workspaceIds: _workspaceIds, session, canManageOffer }: AdsTabProps) {
  void _workspaceIds;

  // §3.1 · rows = child offers (ref). Path C · legacy parentOfferId filter kept
  // at M2 (§3-REV-M3.2 · kỳ 5 K-CAMPAIGN-PAY owns the migration to participation
  // rows). We do NOT switch to fetchCockpitData().refs as the primary row source
  // because it aggregates by ref grain that already collapses when a ref has 0
  // CID; the parentOfferId query surfaces ALL child offers even before their
  // first CID assignment (empty state parity with spec:526-543).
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

  // §3.1 § money cols · +1 cached loader (declared §6-VẾ ⑥). Cumulative luỹ kế
  // (title on th documents this per L-01 · CockpitScope.moneyAxis='cumulative'
  // for netCostOfferUsd/totalPayUsd/totalBonusUsd) — timeframe is required by
  // fetchCockpitData signature but does not affect the columns we consume.
  // [!] K-MONEY-GRAIN kỳ 4 M4 (2026-09-20 · D436 owner-prefix) — money map
  // widened to carry profileCode + ownerName resolved server-side via
  // fetch-data.ts refLink→participation→profile chain. Nullable — legacy
  // refs (no refLink binding) render without the chip.
  let refMoneyByRefId = new Map<
    number,
    {
      totalPayUsd: number;
      totalBonusUsd: number | null;
      netCostOfferUsd: number;
      profileCode: string | null;
      ownerName: string | null;
    }
  >();
  try {
    const cockpit = await fetchCockpitData(session, { offerId, refId: null, timeframe: 'YTD' });
    if (cockpit.refs) {
      refMoneyByRefId = new Map(
        cockpit.refs.map((r) => [
          r.refId,
          {
            totalPayUsd: r.totalPayUsd,
            totalBonusUsd: r.totalBonusUsd,
            netCostOfferUsd: r.netCostOfferUsd,
            profileCode: r.profileCode,
            ownerName: r.ownerName,
          },
        ]),
      );
    }
  } catch {
    // Cockpit unavailable (visibility / not-found) — leave money as '—' rather
    // than break the tab. This mirrors the existing tab's behaviour for STAFF.
    refMoneyByRefId = new Map();
  }

  // Participations for the "+ Thêm ref" dialog (server-fetched · dialog wraps
  // one picker per participation · POST /api/participations/[id]/links).
  const participationsForDialog = canManageOffer
    ? await prisma.offerProfileParticipation.findMany({
        where: { offerId },
        orderBy: [{ createdAt: 'desc' }],
        select: {
          id: true,
          code: true,
          profile: { select: { profileCode: true, owner: { select: { name: true } } } },
        },
      })
    : [];

  // [HARD] IA/N1b-4 · nạp employees 1 LẦN ngoài vòng map (CẤM N+1). Gate
  // canManageOffer — STAFF không dựng nút, KHÔNG tốn query.
  const employees = canManageOffer
    ? await prisma.employee.findMany({
        where: await visibleEmployeesFilter(session),
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      })
    : [];

  const campaigns = await loadCampaignsFull(offerId, session);

  return (
    <div className="aod-ads-wrap">
      {/* ═════════════════════════════════════════════════════════════════
          Affiliate Profile table · spec:507-546 · 7 th
          ═════════════════════════════════════════════════════════════════ */}
      <section className="aod-card aod-card--affprof">
        <header className="aod-card__head">
          <h2 className="aod-card__title">
            Affiliate Profile <span className="aod-card__count">· {refs.length}</span>
          </h2>
          {canManageOffer ? (
            <AddRefLinkDialog offerId={offerId} participations={participationsForDialog} />
          ) : null}
        </header>
        <div className="aod-card__scroll">
          <table className="aod-table aod-table--affprof">
            <thead>
              <tr>
                <th className="aod-th aod-th--violet aod-th--first">Profile code</th>
                <th className="aod-th aod-th--violet aod-th--vsep">Link ref</th>
                <th className="aod-th aod-th--mute aod-th--num">CID</th>
                <th
                  className="aod-th aod-th--mute aod-th--num"
                  title="Luỹ kế toàn thời — không đổi theo khung ngày"
                >
                  {MONEY_LABELS.totalPay.label}
                </th>
                <th
                  className="aod-th aod-th--mute aod-th--num"
                  title="Luỹ kế toàn thời — không đổi theo khung ngày"
                >
                  {MONEY_LABELS.totalBonus.label}
                </th>
                <th
                  className="aod-th aod-th--mute aod-th--num"
                  title="Luỹ kế toàn thời — không đổi theo khung ngày"
                >
                  {MONEY_LABELS.totalAds.label}
                </th>
                <th className="aod-th aod-th--mute aod-th--last">STAFF</th>
              </tr>
            </thead>
            <tbody>
              {refs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="aod-td aod-td--empty">
                    Chưa có ref con. Tạo ref để nhóm CID theo landing URL.
                  </td>
                </tr>
              ) : refs.map((r) => {
                const money = refMoneyByRefId.get(r.id);
                const totalBonus = money?.totalBonusUsd ?? null;
                const profileCode = money?.profileCode ?? null;
                const ownerName = money?.ownerName ?? null;
                return (
                  <tr key={r.id} className="aod-row">
                    <td className="aod-td aod-td--first aod-td--violet-tint">
                      <span className="aod-code">
                        <span className="aod-code__icon" aria-hidden="true">fingerprint</span>
                        {r.refCode ?? `ref#${r.id}`}
                      </span>
                      {profileCode && ownerName && (
                        <span className="aod-owner-chip" data-net="violet" title={`${profileCode} · ${ownerName}`}>
                          <span className="aod-owner-code">{profileCode}</span>
                          <span className="aod-owner-sep"> · </span>
                          <span className="aod-owner-name">{ownerName}</span>
                        </span>
                      )}
                    </td>
                    <td className="aod-td aod-td--violet-tint aod-td--vsep">
                      <div className="aod-linkref">
                        <span className="aod-linkref__icon" aria-hidden="true">link</span>
                        {r.refCode ? `?via=${r.refCode}` : `ref#${r.id}`}
                      </div>
                      {r.landingDomain && (
                        <div className="aod-linkref__sub">{r.landingDomain}</div>
                      )}
                    </td>
                    <td className="aod-td aod-td--num aod-td--cid">{r._count.assignedAccounts}</td>
                    <td className="aod-td aod-td--num">{fmtUsdOrDash(money?.totalPayUsd)}</td>
                    <td className={'aod-td aod-td--num' + (totalBonus === 0 ? ' aod-td--mute' : '')}>
                      {totalBonus == null ? '—' : (totalBonus === 0 ? '$0.00' : fmtUsdOrDash(totalBonus))}
                    </td>
                    <td className="aod-td aod-td--num">{fmtUsdOrDash(money?.netCostOfferUsd)}</td>
                    <td className="aod-td aod-td--last aod-td--staff">
                      {canManageOffer ? (
                        <AssignEmployeeButton
                          offerId={r.id}
                          currentEmployeeId={r.assignedEmployeeId}
                          currentEmployeeName={r.assignedEmployee?.name}
                          employees={employees}
                        />
                      ) : r.assignedEmployee?.name ? (
                        <span className="aod-staff">
                          <span className="aod-staff__avatar" aria-hidden="true">
                            {r.assignedEmployee.name.slice(0, 1).toUpperCase()}
                          </span>
                          {r.assignedEmployee.name}
                        </span>
                      ) : (
                        <span className="aod-pill aod-pill--unassigned">chưa giao</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ═════════════════════════════════════════════════════════════════
          Campaigns table · spec:548-621 · 14 th
          ═════════════════════════════════════════════════════════════════ */}
      <section className="aod-card aod-card--campaigns">
        <header className="aod-card__head">
          <h2 className="aod-card__title">
            Campaigns <span className="aod-card__count">· {campaigns.length}</span>
          </h2>
          {/* [HARD] luật 22 · Export href stays from route constant · label per
              D406 "Export XLSX" — endpoint switched to XLSX in K-MONEY-GRAIN
              kỳ 4 M1 (γ · 2026-09-20 · Lối A shared workbook helper). */}
          <a href="/api/export/campaigns" className="aod-btn-ghost">
            <span className="aod-btn-ghost__icon" aria-hidden="true">download</span>
            Export XLSX
          </a>
        </header>
        <div className="aod-card__scroll">
          <table className="aod-table aod-table--campaigns">
            <thead>
              <tr>
                <th className="aod-th aod-th--teal aod-th--first">CID</th>
                <th className="aod-th aod-th--violet">Profile Code</th>
                <th className="aod-th aod-th--violet aod-th--vsep">Link Ref</th>
                <th className="aod-th aod-th--sky">Campaign</th>
                <th className="aod-th aod-th--sky">GPM Profile</th>
                <th className="aod-th aod-th--sky aod-th--num">Impr</th>
                <th className="aod-th aod-th--sky aod-th--num">Clicks</th>
                <th className="aod-th aod-th--sky aod-th--num">CTR</th>
                <th
                  className="aod-th aod-th--sky aod-th--num"
                  title="Hiện số thật khi CID chỉ có 1 campaign đang chạy; CID nhiều campaign để — (Google thanh toán theo tài khoản, không theo campaign)"
                >
                  {MONEY_LABELS.totalPay.label}
                </th>
                <th
                  className="aod-th aod-th--sky aod-th--num"
                  title="Hiện số thật khi CID chỉ có 1 campaign đang chạy; CID nhiều campaign để — (Google thanh toán theo tài khoản, không theo campaign)"
                >
                  {MONEY_LABELS.totalBonus.label}
                </th>
                <th className="aod-th aod-th--sky aod-th--num aod-th--vsep">{MONEY_LABELS.totalAds.label}</th>
                <th className="aod-th aod-th--amber aod-th--num">Avg.CPC</th>
                <th className="aod-th aod-th--mute">Staff</th>
                <th className="aod-th aod-th--mute aod-th--last">Updated</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={14} className="aod-td aod-td--empty">
                    Không có campaign gán vào offer này.
                  </td>
                </tr>
              ) : campaigns.map((c) => {
                const paused = (c.status ?? '').toUpperCase() === 'PAUSED';
                const hasMetric = c.clicks != null || c.impressions != null || c.costCumulative != null;
                return (
                  <tr key={c.id} className="aod-row">
                    <td className="aod-td aod-td--first aod-td--teal-tint">
                      <span className="aod-cid">{c.cid}</span>
                    </td>
                    <td className="aod-td aod-td--violet-tint">
                      {c.refCode ? (
                        <span className="aod-code">
                          <span className="aod-code__icon" aria-hidden="true">fingerprint</span>
                          {c.refCode}
                        </span>
                      ) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--violet-tint aod-td--vsep">
                      {c.refLinkCode || c.refLinkViaCode ? (
                        <span className="aod-linkref">
                          <span className="aod-linkref__icon" aria-hidden="true">link</span>
                          {c.refLinkViaCode ? `?via=${c.refLinkViaCode}` : c.refLinkCode}
                        </span>
                      ) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className={'aod-td aod-td--sky-tint aod-td--campaign' + (paused ? ' aod-td--paused' : '')}>
                      {c.campaignName}
                    </td>
                    <td className="aod-td aod-td--sky-tint aod-td--gpm">
                      {c.gpmProfileLabel ?? <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--sky-tint aod-td--num">
                      {hasMetric ? fmtCount(c.impressions) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--sky-tint aod-td--num">
                      {hasMetric ? fmtCount(c.clicks) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--sky-tint aod-td--num">
                      {hasMetric ? fmtPct2(c.ctr) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--sky-tint aod-td--num">
                      {/* D452 · real per-CID Total Pay only on the CID's sole
                          ENABLED campaign; else '—' (fmtUsdOrDash: null → '—'). */}
                      {fmtUsdOrDash(c.totalPayUsd)}
                    </td>
                    <td className="aod-td aod-td--sky-tint aod-td--num">
                      {/* D452 · Total Bonus '—' when missing OR negative (D217/
                          D218 · bonusIsDash), else the real $ number. */}
                      {bonusIsDash(c.totalBonusUsd)
                        ? <span className="aod-cell--empty">—</span>
                        : fmtUsdOrDash(c.totalBonusUsd)}
                    </td>
                    <td className="aod-td aod-td--sky-tint aod-td--num aod-td--vsep aod-td--total-ads">
                      {hasMetric ? fmtNative(c.costCumulative, c.currency) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--amber-tint aod-td--num">
                      {c.cpcNative != null ? (
                        <span className="aod-pill aod-pill--cpc">
                          {c.currency ? `${c.currency} ` : ''}{c.cpcNative.toFixed(2)}
                        </span>
                      ) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--staff">
                      {c.employeeName ? (
                        <span className="aod-staff">
                          <span className="aod-staff__avatar" aria-hidden="true">
                            {c.employeeName.slice(0, 1).toUpperCase()}
                          </span>
                          {c.employeeName}
                        </span>
                      ) : <span className="aod-cell--empty">—</span>}
                    </td>
                    <td className="aod-td aod-td--last aod-td--updated">{fmtDateDMY(c.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
