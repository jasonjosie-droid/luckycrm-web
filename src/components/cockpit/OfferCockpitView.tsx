// IA/N1b-2 (2026-08-12) · OfferCockpitView — full cockpit render, ONE source
// KT/K2b (2026-08-14) — đổi tên route con sang /affiliate-offers (D64).
// dùng cho:
//   · /campaigns/overview  (legacy · showBadgeWt=true · basePath=/campaigns/overview)
//   · /affiliate-offers/[id]?tab=cockpit (mới · showBadgeWt=false · basePath=/affiliate-offers/<id>)
//
// Trước tách: campaigns/overview/page.tsx (:607-1130) ~525 dòng render inline.
// Sau tách: cùng render, hai chỗ gọi, không second-copy [[second-copy-always-drifts]].
//
// [HARD] 6 ràng buộc UI cockpit-D (project_cockpit_d_shipped) giữ nguyên vì UI
// cùng file. Prop `showBadgeWt` chỉ bật/tắt <span wt="W**"> — badge, không
// đổi số/logic. `basePath` chỉ đổi target của ref switcher.
//
// KHÔNG viết lại query/formula. Tất cả loader ở lib/cockpit/tab-view-loaders.

import { redirect } from 'next/navigation';
import type { Session } from '@/lib/auth';
import { getEffectiveRole, hasAtLeast } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';
import { prisma } from '@/lib/db';
import { fetchCockpitData, MembershipInactiveError } from '@/lib/cockpit/fetch-data';
import type { CockpitPayload } from '@/lib/cockpit/types';
import { parseTimeframeParam } from '@/lib/dashboard/timeframe';
import TimeframeControl from '@/components/timeframe/TimeframeControl';
import ExplainButton from '@/components/ExplainButton';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';
import { fmtDate } from '@/lib/format';
import {
  loadCampaignsForProject,
  loadCidCards,
  loadCommissionByPeriod,
  loadTeamLeaderboard,
  type TeamRow,
} from '@/lib/cockpit/tab-view-loaders';
import {
  Card,
  CardHead,
  KpiTile,
  Tag,
  fmtUsd,
  fmtCount,
  fmtPct,
  fmtRoi,
} from './CockpitPrimitives';

export type OfferCockpitViewProps = {
  session: Session;
  offerId: number;
  refId: number | null;
  workspaceIds: number[];
  searchParamsSource: { get(k: string): string | null };
  /** Bật badge W** góc phải Card (legacy /campaigns/overview). Tab cockpit ở
   *  /affiliate-offers/[id] để FALSE — 0 badge trên UI (§4.5b mục 3 · luật 20+25). */
  showBadgeWt: boolean;
  /** Base path cho ref switcher — `/campaigns/overview` (giữ `?p=`) hoặc
   *  `/affiliate-offers/<offerId>` (offerId tan vào path segment, `?r=` giữ). */
  basePath: string;
  /** Cách build URL "tổng ref" (bỏ ref filter). campaigns dùng `?p=<id>`,
   *  affiliate-offers dùng basePath thuần. */
  totalRefHref: string;
  /** Cách build URL 1 ref cụ thể. */
  buildRefHref: (refId: number) => string;
  /** URL để redirect khi offer/ref không tồn tại. Khác cho /campaigns/overview
   *  vs /affiliate-offers/[id]. Try/catch quanh JSX server component KHÔNG bắt được
   *  async throw, nên xử lý redirect trong chính component. */
  notFoundHref: string;
};

export async function OfferCockpitView({
  session,
  offerId,
  refId,
  workspaceIds,
  searchParamsSource,
  showBadgeWt,
  basePath: _basePath,
  totalRefHref,
  buildRefHref,
  notFoundHref,
}: OfferCockpitViewProps) {
  void _basePath; // hiện chỉ dùng qua totalRefHref/buildRefHref; giữ prop để rõ ngữ nghĩa

  const { timeframe } = parseTimeframeParam(searchParamsSource);

  let payload: CockpitPayload;
  try {
    payload = await fetchCockpitData(session, { offerId, refId, timeframe });
  } catch (err) {
    if (err instanceof MembershipInactiveError) redirect('/limbo');
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('COCKPIT_PROJECT_NOT_FOUND') || msg.startsWith('COCKPIT_REF_NOT_IN_PROJECT')) {
      redirect(notFoundHref);
    }
    throw err;
  }

  const { header, refs, cids, inv1, scope } = payload;
  const isRefView = 'refId' in header;
  const projectHeader = !isRefView ? (header as import('@/lib/cockpit/types').CockpitProjectHeader) : null;

  // W22/W14/W16/W15 song song.
  const accs = await prisma.googleAdsAccount.findMany({
    where: {
      ...(await visibleAccountsFilter(session)),
      cid: { in: cids.map((c) => c.cid) },
    },
    select: { id: true, cid: true, affiliateOfferId: true },
  });
  const accountIds = accs.map((a) => a.id);

  const { wsRole } = await getEffectiveRole(session);
  // K11 (D95): dẫn xuất từ thang — LEADER+ (SYSTEM bypass) mới thấy team panel.
  const canSeeTeam = !!session.isSystem || wsRole === 'SYSTEM' || hasAtLeast(wsRole ?? '', 'LEADER');

  const refIdsForData = isRefView ? [(header as import('@/lib/cockpit/types').CockpitRefRow).refId] : (refs?.map((r) => r.refId) ?? []);
  const offerIdsForComm = [offerId, ...refIdsForData];

  const [campaigns, cidCards, commByPeriod, team] = await Promise.all([
    loadCampaignsForProject(accountIds),
    loadCidCards(accountIds, workspaceIds),
    loadCommissionByPeriod(offerIdsForComm),
    canSeeTeam ? loadTeamLeaderboard(refIdsForData) : Promise.resolve([] as TeamRow[]),
  ]);

  const totalCommAccrual = header.commAccrualUsd;
  const totalCommCash = header.commCashUsd;
  const cashPL = header.cashPLUsd;
  const accrualPL = header.accrualPLUsd;
  const pnlTone: 'bad' | 'good' = accrualPL != null && accrualPL < 0 ? 'bad' : 'good';
  const cidCount = isRefView ? (header as import('@/lib/cockpit/types').CockpitRefRow).cidCount : projectHeader?.cidCount ?? 0;
  const refCount = isRefView ? 1 : projectHeader?.refCount ?? 0;

  let latestPeriodStr: string | null = null;
  for (const c of cidCards.values()) {
    if (c.lastPeriod && (!latestPeriodStr || c.lastPeriod > latestPeriodStr)) latestPeriodStr = c.lastPeriod;
  }

  const moneyAxisNote =
    scope.moneyAxis === 'cumulative'
      ? 'Luỹ kế toàn thời — KHÔNG đổi theo khung thời gian'
      : 'Theo kỳ đã chọn';

  // Helper: bật/tắt badge wt dựa trên prop.
  const wt = (code: string): string | undefined => (showBadgeWt ? code : undefined);

  return (
    <div className="mx-auto max-w-[1560px] px-5 py-4 pb-16 text-primary">
      {/* Thanh trên: ref switcher + timeframe + explain */}
      <div className="flex justify-between mb-3 gap-3 flex-wrap items-center">
        {/* Ref switcher — link-based, no client state.
            §4.5b mục 1: mọi số trong Cockpit đổi theo ref đang chọn. */}
        <div className="flex items-center gap-3 flex-wrap ml-auto">
          {!isRefView && refs && refs.length > 0 && (
            <div className="inline-flex border border-decorative rounded-lg overflow-hidden text-[12px] bg-surface-panel">
              <a
                href={totalRefHref}
                className={
                  refId == null
                    ? 'px-3 py-1.5 bg-action-primary text-on-solid font-semibold'
                    : 'px-3 py-1.5 text-secondary hover:bg-surface-raised'
                }
              >
                Tổng {refs.length} ref
              </a>
              {refs.slice(0, 6).map((r) => (
                <a
                  key={r.refId}
                  href={buildRefHref(r.refId)}
                  className="px-3 py-1.5 text-secondary hover:bg-surface-raised border-l border-decorative"
                >
                  {r.refCode ? `?via=${r.refCode}` : `ref#${r.refId}`}
                </a>
              ))}
              {refs.length > 6 && <span className="px-3 py-1.5 text-secondary border-l border-decorative">+{refs.length - 6}</span>}
            </div>
          )}
          {isRefView && (
            <a href={totalRefHref} className="text-[12px] text-link hover:underline">
              ← Quay lại tổng ref
            </a>
          )}
          <TimeframeControl showCompare={false} />
          <ExplainButton topic="billing-canon" />
          {showBadgeWt && (
            <span className="font-mono text-[11px] bg-surface-sunken text-secondary px-1.5 py-0.5 rounded">W10</span>
          )}
        </div>
      </div>

      {/* HÀNG 1: W02 (identity) + W07 (EPC gauge) */}
      <div className="grid gap-3 mb-3 lg:grid-cols-[1fr_400px]">
        {/* W02 · Identity */}
        <Card className="p-4.5 pl-5 border-l-4 border-l-action-primary" wt={wt('W02')}>
          <h2 className="text-[30px] font-semibold text-primary flex items-center gap-2.5 flex-wrap leading-tight">
            {isRefView
              ? (header as import('@/lib/cockpit/types').CockpitRefRow).offerName
              : projectHeader?.offerName}
            {projectHeader?.projectCode && (
              <span className="font-mono text-[15px] bg-surface-sunken text-secondary px-2.5 py-0.5 rounded">{projectHeader.projectCode}</span>
            )}
            {projectHeader?.regStatus && (
              <Tag tone={projectHeader.regStatus === 'Approved' ? 'good' : projectHeader.regStatus === 'Rejected' ? 'bad' : 'warn'}>{projectHeader.regStatus}</Tag>
            )}
            {/* K7b (2026-08-17 · D55): bộ stage mới 7 giá trị — 'Vít' là stage "đang bung mạnh"
                (thay 'Scale' cũ) ⇒ tone warn để nổi bật; 'Dừng'/'Từ chối'/'Scam' = bad; còn lại = info. */}
            {projectHeader?.stage && (
              <Tag tone={
                projectHeader.stage === 'Vít' ? 'warn' :
                (projectHeader.stage === 'Dừng' || projectHeader.stage === 'Từ chối' || projectHeader.stage === 'Scam') ? 'bad' :
                'info'
              }>{projectHeader.stage}</Tag>
            )}
          </h2>
          <div className="text-secondary text-[17px] mt-2.5 flex gap-2.5 flex-wrap items-center leading-relaxed">
            {projectHeader?.niche && <span>Ngách <b className="text-primary">{projectHeader.niche}</b></span>}
            {projectHeader?.landingDomain && (
              <>
                <span aria-hidden="true" className="text-decorative">·</span>
                <span>Domain <b className="text-primary">{projectHeader.landingDomain}</b></span>
              </>
            )}
            <span aria-hidden="true" className="text-decorative">·</span>
            <span><b className="text-primary">{refCount}</b> ref</span>
            <span aria-hidden="true" className="text-decorative">·</span>
            <span><b className="text-primary">{cidCount}</b> CID</span>
          </div>
        </Card>

        {/* W07 · EPC gauge vs 2 CPC */}
        <Card wt={wt('W07')}>
          <CardHead title="Biên trên mỗi click" sub="EPC vs 2 loại CPC" />
          <div className="p-3.5 flex gap-3.5 items-center">
            <svg viewBox="0 0 100 100" className="w-[88px] h-[88px] flex-shrink-0" aria-hidden="true">
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--surface-sunken)" strokeWidth={11} />
              {header.epcUsd != null && header.cpcAdsUsd != null && header.cpcAdsUsd > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke={header.epcUsd >= header.cpcAdsUsd ? 'var(--data-pos)' : 'var(--data-neg)'}
                  strokeWidth={11}
                  strokeDasharray={`${Math.min(1, Math.abs(header.epcUsd / header.cpcAdsUsd)) * 251} 251`}
                  transform="rotate(-90 50 50)"
                  strokeLinecap="round"
                />
              )}
              <text x="50" y="47" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--text-primary)">
                {header.epcUsd != null ? `$${header.epcUsd.toFixed(2)}` : '—'}
              </text>
              <text x="50" y="62" textAnchor="middle" fontSize="7" fill="var(--text-secondary)">
                EPC
              </text>
            </svg>
            <div className="flex-1 text-[12.5px]">
              <div className="flex justify-between border-b border-dashed border-subtle py-1.5">
                <span>CPC theo <b>chi tiêu</b></span>
                <b className="tabular-nums text-primary">{header.cpcAdsUsd != null ? fmtUsd(header.cpcAdsUsd) : '—'}</b>
              </div>
              <div className="flex justify-between border-b border-dashed border-subtle py-1.5">
                <span>→ biên/click phát sinh</span>
                <b className={`tabular-nums ${(header.marginPerClickAccrualUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                  {header.marginPerClickAccrualUsd != null ? fmtUsd(header.marginPerClickAccrualUsd) : '—'}
                </b>
              </div>
              <div className="flex justify-between border-b border-dashed border-subtle py-1.5">
                <span>CPC theo <b>tiền đã trả</b></span>
                <b className="tabular-nums text-primary">{header.cpcPayUsd != null ? fmtUsd(header.cpcPayUsd) : '—'}</b>
              </div>
              <div className="flex justify-between py-1.5">
                <span>→ biên/click tiền mặt</span>
                <b className={`tabular-nums ${(header.marginPerClickCashUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                  {header.marginPerClickCashUsd != null ? fmtUsd(header.marginPerClickCashUsd) : '—'}
                </b>
              </div>
            </div>
          </div>
          {header.epcUsd == null && header.cpcAdsUsd == null && (
            <div className="mx-3.5 mb-3 p-2.5 bg-status-warn-bg text-status-warn-fg text-[11.5px] rounded">
              Chưa có dữ liệu clicks cho ref/dự án này — không đo được EPC/CPC. Không phải bug (CANON §4b): dấu — nghĩa là &quot;không đo được&quot;, khác 0.
            </div>
          )}
        </Card>
      </div>

      {/* HÀNG 2: 5 KPI hero */}
      <div className="grid gap-3 mb-5 sm:grid-cols-2 xl:grid-cols-5">
        <KpiTile
          wt={wt('W03')}
          tone="action"
          label={<span className="inline-flex items-center gap-1"><Icon name="attach_money" size={14} /> {MONEY_LABELS.totalAds.label} · chi tiêu CID</span>}
          value={fmtUsd(header.netCostOfferUsd)}
          // D218 · HF-BONUS-SURFACE · Total Bonus = netCost − Total Pay (không
          // trừ balance). Ca âm (prepaid dư · D217) render '—' để phân biệt với
          // 0 = "không có khuyến mãi thật". §K6-β3-b-2 · D226 — null=không quyền
          // (permKey `totalBonus`) cũng render '—' bằng cùng khuôn.
          sub={<>{MONEY_LABELS.totalBonus.label} <b>{header.totalBonusUsd != null && header.totalBonusUsd >= 0 ? fmtUsd(header.totalBonusUsd) : '—'}</b></>}
          splits={[<span key="c">{fmtCount(cidCount)} CID</span>, <span key="cpc">CPC {header.cpcAdsUsd != null ? fmtUsd(header.cpcAdsUsd) : '—'}</span>]}
        />
        <KpiTile
          wt={wt('W04')}
          tone="info"
          label={<span className="inline-flex items-center gap-1"><Icon name="credit_card" size={14} /> {MONEY_LABELS.totalPay.label} · đã settled</span>}
          value={fmtUsd(header.totalPayUsd)}
          sub={<>Chênh dồn tích {fmtUsd((header.netCostOfferUsd) - (header.totalPayUsd))}</>}
          splits={[<span key="cpc">CPC {header.cpcPayUsd != null ? fmtUsd(header.cpcPayUsd) : '—'}</span>]}
        />
        <KpiTile
          wt={wt('W05')}
          tone="good"
          label={<span className="inline-flex items-center gap-1"><Icon name="card_giftcard" size={14} /> {MONEY_LABELS.hoaHong.label} · gồm dự kiến</span>}
          value={totalCommAccrual != null ? fmtUsd(totalCommAccrual) : '—'}
          sub={
            totalCommAccrual != null && totalCommCash != null
              ? <>đã nhận <b>{fmtUsd(totalCommCash)}</b> · chờ <b>{fmtUsd(totalCommAccrual - totalCommCash)}</b></>
              : 'STAFF · ẩn theo phân quyền'
          }
          splits={[
            <span key="epc">EPC {header.epcUsd != null ? fmtUsd(header.epcUsd) : '—'}</span>,
            <span key="clk">{fmtCount(header.clicks)} click</span>,
          ]}
        />
        <KpiTile
          wt={wt('W06')}
          tone={pnlTone}
          label={<span className="inline-flex items-center gap-1"><Icon name="trending_down" size={14} /> Lãi ròng · dồn tích</span>}
          value={accrualPL != null ? fmtUsd(accrualPL) : '—'}
          sub={cashPL != null ? <>tiền mặt <b>{fmtUsd(cashPL)}</b></> : 'STAFF · ẩn'}
          splits={[
            <span key="roi-a">ROI dồn {fmtRoi(header.roiAccrual)}</span>,
            <span key="roi-c">ROI cash {fmtRoi(header.roiCash)}</span>,
          ]}
        />
        <KpiTile
          wt={wt('W19')}
          tone="neutral"
          label={<span className="inline-flex items-center gap-1"><Icon name="sync" size={14} /> Kỳ dữ liệu mới nhất</span>}
          value={latestPeriodStr ?? '—'}
          sub={`${cidCards.size}/${cidCount} CID có kỳ sao kê`}
          splits={[
            <span key="ax">
              Trục tiền: <b>{scope.moneyAxis === 'cumulative' ? 'luỹ kế' : 'theo kỳ'}</b>
            </span>,
          ]}
        />
      </div>

      {/* Nhãn trục tiền — bắt buộc khi cumulative (§3i F1 · ràng buộc cockpit-D #2) */}
      {scope.moneyAxis === 'cumulative' && (
        <div className="mb-3 px-3.5 py-2 bg-status-info-bg text-status-info-fg text-[12px] rounded-lg border border-decorative">
          <span className="inline-flex items-center gap-1"><Icon name="info" size={12} /><b>Trục tiền · </b></span>{moneyAxisNote}. Áp dụng cho EPC · biên/click × 2 · ROI × 2 · Lãi × 2 vì money (spend/pay) là luỹ kế toàn thời — kéo comm về cùng trục để 7 chỉ số suy diễn có nghĩa. Khi AccountStatementPeriod.campaigns có dữ liệu, sẽ mở lại theo kỳ.
        </div>
      )}

      {/* HÀNG 3: W12-bridge + W16 */}
      <div className="grid gap-3 mb-3 lg:grid-cols-[1.55fr_1fr]">
        {/* W12-bridge · Cash ↔ Accrual */}
        <Card wt={wt('W12-bridge')}>
          <CardHead title="Cầu nối Cash ↔ Accrual" sub="hai hệ song song · N1/N2" />
          <div className="overflow-x-auto">
            <table className="lp-table w-full text-[12.5px]">
              <thead>
                <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                  <th className="text-left px-3 py-2 font-medium border-b border-decorative">Khoản mục</th>
                  <th className="text-right px-3 py-2 font-medium border-b border-decorative">Cash (thật vào/ra)</th>
                  <th className="text-right px-3 py-2 font-medium border-b border-decorative">Accrual (kỳ phát sinh)</th>
                  <th className="text-right px-3 py-2 font-medium border-b border-decorative">Chênh</th>
                </tr>
              </thead>
              <tbody>
                <tr className="hover:bg-surface-raised">
                  <td className="px-3 py-2 border-b border-subtle">{MONEY_LABELS.hoaHong.label}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{totalCommCash != null ? fmtUsd(totalCommCash) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{totalCommAccrual != null ? fmtUsd(totalCommAccrual) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums text-data-pos">
                    {totalCommAccrual != null && totalCommCash != null ? fmtUsd(totalCommAccrual - totalCommCash) : '—'}
                  </td>
                </tr>
                <tr className="hover:bg-surface-raised">
                  <td className="px-3 py-2 border-b border-subtle">Chi phí quảng cáo</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(header.totalPayUsd)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(header.netCostOfferUsd)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums text-data-neg">
                    +{fmtUsd((header.netCostOfferUsd) - (header.totalPayUsd))}
                  </td>
                </tr>
                <tr className="bg-surface-raised font-semibold">
                  <td className="px-3 py-2">Lãi</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${(cashPL ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {cashPL != null ? fmtUsd(cashPL) : '—'}
                  </td>
                  <td className={`px-3 py-2 text-right tabular-nums ${(accrualPL ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {accrualPL != null ? fmtUsd(accrualPL) : '—'}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-secondary">—</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="p-3.5 pt-2.5">
            <div className="p-2.5 bg-status-warn-bg text-status-warn-fg text-[11.5px] rounded flex items-start gap-2">
              <Icon name="notification_important" size={14} />
              <span><b>Đọc kỹ trước khi chia tiền:</b> Chênh Cash↔Accrual chủ yếu vì <b>tiền quảng cáo đã tiêu nhưng chưa tới ngưỡng Google charge</b>. Chỉ phần CID chết/khoá vĩnh viễn mới thành lãi thật. Xem CANON §5.</span>
            </div>
          </div>
        </Card>

        {/* W16 · Dòng hoa hồng theo kỳ */}
        <Card wt={wt('W16')}>
          <CardHead title="Dòng hoa hồng theo kỳ" sub="kỳ phát sinh → trạng thái" />
          <div className="max-h-[300px] overflow-y-auto">
            {commByPeriod.length === 0 ? (
              <div className="px-3.5 py-6 text-center text-secondary text-[12px]">
                Không có CommissionEntry (USD) cho dự án/ref này.
              </div>
            ) : (
              commByPeriod.map((c) => (
                <div key={`${c.earnedMonth}|${c.status}`} className="px-3.5 py-2.5 border-b border-subtle text-[12.5px]">
                  <div className="flex justify-between items-center gap-2 flex-wrap">
                    <span>
                      Kỳ <b>{c.earnedMonth}</b> · <b>{fmtUsd(c.grossUsd)}</b>
                    </span>
                    <Tag tone={c.status === 'RECEIVED' ? 'good' : c.status === 'APPROVED' ? 'warn' : c.status === 'PENDING' ? 'info' : 'bad'}>
                      {c.status}
                    </Tag>
                  </div>
                  <div className="text-secondary text-[10.5px] mt-0.5">
                    {c.count} dòng
                    {c.lastReceivedAt && ` · nhận cuối ${fmtDate(c.lastReceivedAt)}`}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* HÀNG 4: W13 · Bảng ref */}
      <Card className="mb-3" wt={wt('W13')}>
        <CardHead
          title={<>Bảng link ref · bấm dòng để mở ref riêng</>}
          sub={isRefView ? '(đang xem 1 ref)' : `${refs?.length ?? 0} ref`}
        />
        <div className="overflow-x-auto">
          <table className="lp-table w-full text-[12.5px]">
            <thead>
              <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                <th className="text-left px-3 py-2 font-medium border-b border-decorative">Link ref</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">CID</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Impr</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Clicks</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">CTR</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">{MONEY_LABELS.totalAds.label}</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">{MONEY_LABELS.totalPay.label}</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">{MONEY_LABELS.totalBonus.label}</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Comm (đã nhận)</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Comm (gồm dự kiến)</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">EPC</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Lãi dồn</th>
                <th className="text-right px-3 py-2 font-medium border-b border-decorative">Lãi cash</th>
              </tr>
            </thead>
            <tbody>
              {(isRefView
                ? [header as import('@/lib/cockpit/types').CockpitRefRow]
                : refs ?? []
              ).map((r) => (
                <tr key={r.refId} className="hover:bg-surface-raised">
                  <td className="px-3 py-2 border-b border-subtle">
                    <a href={buildRefHref(r.refId)} className="text-link hover:underline font-semibold">
                      {r.refCode ? `?via=${r.refCode}` : `ref#${r.refId}`}
                    </a>
                    {r.landingDomain && <div className="text-secondary text-[11px]">{r.landingDomain}</div>}
                  </td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.cidCount}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtCount(r.impressions)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtCount(r.clicks)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtPct(r.ctr)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(r.netCostOfferUsd)}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{fmtUsd(r.totalPayUsd)}</td>
                  {/* D218 · HF-BONUS-SURFACE · Total Bonus per-ref = netCost − Total Pay.
                      Ca âm (prepaid dư · D217) render '—' — tách với 0 = "không khuyến mãi".
                      §K6-β3-b-2 · D226 — null=không quyền cũng render '—' (cùng khuôn). */}
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.totalBonusUsd != null && r.totalBonusUsd >= 0 ? fmtUsd(r.totalBonusUsd) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.commCashUsd != null ? fmtUsd(r.commCashUsd) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.commAccrualUsd != null ? fmtUsd(r.commAccrualUsd) : '—'}</td>
                  <td className="px-3 py-2 border-b border-subtle text-right tabular-nums">{r.epcUsd != null ? fmtUsd(r.epcUsd) : '—'}</td>
                  <td className={`px-3 py-2 border-b border-subtle text-right tabular-nums ${(r.accrualPLUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {r.accrualPLUsd != null ? fmtUsd(r.accrualPLUsd) : '—'}
                  </td>
                  <td className={`px-3 py-2 border-b border-subtle text-right tabular-nums ${(r.cashPLUsd ?? 0) >= 0 ? 'text-data-pos' : 'text-data-neg'}`}>
                    {r.cashPLUsd != null ? fmtUsd(r.cashPLUsd) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* HÀNG 5: W22 (campaigns) + W14 (CID sức khoẻ + cards) + W15 (Team) + W18 (Fees) */}
      <div className="grid gap-3 mb-3 lg:grid-cols-4">
        {/* W22 · Campaign (KHÔNG comm — Jason chốt 11/08) */}
        <Card wt={wt('W22')}>
          <CardHead
            title="Campaign"
            sub={`${campaigns.length} · latest-per-campaign`}
          />
          <div className="max-h-[300px] overflow-y-auto">
            <table className="lp-table w-full text-[12px]">
              <thead>
                <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                  <th className="text-left px-2.5 py-1.5 font-medium border-b border-decorative">Campaign</th>
                  <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">Chi tiêu (luỹ kế)</th>
                  <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">Clicks</th>
                  <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">CPC</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.length === 0 ? (
                  <tr><td colSpan={4} className="px-2.5 py-4 text-center text-secondary">Không có campaign trong scope.</td></tr>
                ) : campaigns.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-raised">
                    <td className="px-2.5 py-1.5 border-b border-subtle">
                      <div className="font-medium">{c.campaignName}</div>
                      <div className="text-secondary text-[10.5px]">{c.biddingStrategyType ?? '—'}{c.status ? ` · ${c.status}` : ''}</div>
                    </td>
                    <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">
                      {c.costCumulative != null
                        ? `${c.currency ? c.currency + ' ' : ''}${c.costCumulative.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                        : '—'}
                    </td>
                    <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">{fmtCount(c.clicks)}</td>
                    <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">
                      {c.cpcNative != null ? c.cpcNative.toFixed(2) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-3.5 py-2 border-t border-decorative text-[10.5px] text-secondary flex items-start gap-1.5">
            <Icon name="warning" size={11} className="mt-[1px] text-status-warn-fg" />
            <span>Cột &quot;Chi tiêu (luỹ kế)&quot; đọc <code>latestMetricPerCampaign</code> (khối S) vì <code>CampaignDailyMetric.cost</code> là snapshot lặp — SUM chéo ngày = nhân số lần sync. KHÔNG hiện hoa hồng ở cấp campaign (Jason chốt 11/08 · CommissionEntry không có <code>campaignId</code>).</span>
          </div>
        </Card>

        {/* W14 · Sức khoẻ CID + thẻ */}
        <Card wt={wt('W14')}>
          <CardHead title="Sức khoẻ CID + Thẻ" sub={`${cids.length} CID`} />
          <div className="max-h-[300px] overflow-y-auto">
            {cids.length === 0 ? (
              <div className="px-3.5 py-6 text-center text-secondary text-[12px]">Không có CID trong scope.</div>
            ) : cids.slice(0, 20).map((c) => {
              const cardData = cidCards.get(c.cid);
              const tone: 'good' | 'bad' | 'warn' | 'neutral' =
                c.computedStatus === 'LIMITED' || c.computedStatus === 'SUSPENDED' ? 'bad'
                : c.computedStatus === 'WARNING' ? 'warn'
                : c.computedStatus === 'ACTIVE' ? 'good' : 'neutral';
              return (
                <div key={c.cid} className="px-3.5 py-2.5 border-b border-subtle text-[12.5px]">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <b className="font-mono">{c.cid}</b>
                    <Tag tone={tone}>{c.computedStatus ?? c.status ?? '—'}</Tag>
                  </div>
                  <div className="text-secondary text-[10.5px] mt-0.5">{c.loginEmailMasked}{c.currency ? ` · ${c.currency}` : ''}</div>
                  {cardData && cardData.cards.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {cardData.cards.slice(0, 3).map((cd, i) => (
                        <span key={i} className="inline-block bg-surface-sunken text-secondary px-1.5 py-0.5 rounded text-[10.5px] font-mono">
                          {cd.brand} ••{cd.last4}
                        </span>
                      ))}
                      <span className="text-[10.5px] text-secondary">kỳ {cardData.lastPeriod}</span>
                    </div>
                  )}
                  {c.unresolvedRef && (
                    <div className="mt-1 text-[10.5px] text-data-neg flex items-center gap-1"><Icon name="warning" size={10} /> chưa gán ref (nằm ngoài tầng)</div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {/* W15 · Team (LEADER+) */}
        <Card wt={wt('W15')}>
          <CardHead
            title="Team trong dự án"
            right={canSeeTeam ? <Tag tone="info">LEADER+</Tag> : <Tag>ẩn</Tag>}
          />
          {!canSeeTeam ? (
            <div className="px-3.5 py-6 text-center text-secondary text-[12px]">
              Cần vai trò LEADER trở lên để xem xếp hạng team.
            </div>
          ) : team.length === 0 ? (
            <div className="px-3.5 py-6 text-center text-secondary text-[12px]">
              Chưa có ref nào có <code>assignedEmployeeId</code> — dùng hộp thoại giao ref để gán.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="lp-table w-full text-[12px]">
                <thead>
                  <tr className="bg-surface-raised text-secondary text-[11px] uppercase tracking-wide">
                    <th className="text-left px-2.5 py-1.5 font-medium border-b border-decorative">Người</th>
                    <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">Ref</th>
                    <th className="text-right px-2.5 py-1.5 font-medium border-b border-decorative">CID</th>
                  </tr>
                </thead>
                <tbody>
                  {team.map((t) => (
                    <tr key={t.employeeId} className="hover:bg-surface-raised">
                      <td className="px-2.5 py-1.5 border-b border-subtle">{t.name}</td>
                      <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">{t.refCount}</td>
                      <td className="px-2.5 py-1.5 border-b border-subtle text-right tabular-nums">{t.cidCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* W18 · Tax + Fees + Adjustment (số thật từ payload, KHÔNG biểu thức tự chế) */}
        <Card wt={wt('W18')}>
          <CardHead title="Tax · Fee · Adjustment" sub="cấu phần chi phí phụ" />
          <div className="p-3.5">
            <div className="flex justify-between border-b border-dashed border-subtle py-1.5 text-[12.5px]">
              <span>Tổng phí (feesTotalUsd)</span>
              <b className="text-primary tabular-nums">{fmtUsd(header.feesTotalUsd)}</b>
            </div>
            <div className="flex justify-between border-b border-dashed border-subtle py-1.5 text-[12.5px]">
              <span>Điều chỉnh (adjustmentTotalUsd)</span>
              <b className="text-primary tabular-nums">{fmtUsd(header.adjustmentTotalUsd)}</b>
            </div>
            <div className="flex justify-between border-b border-dashed border-subtle py-1.5 text-[12.5px]">
              <span>netCost (Ads + otherCost + adj + fees)</span>
              <b className="text-primary tabular-nums">{fmtUsd(header.netCostUsd)}</b>
            </div>
            <div className="mt-2 text-[10.5px] text-secondary">
              Phân bổ chi tiết VAT/DST/Reg theo từng loại chưa tách ra — chờ luồng L-5 đối soát VCC + parser phí chi tiết. Xem CANON §4c.
            </div>
          </div>
        </Card>
      </div>

      {/* ĐÁY: W09-tương-đương băng cảnh báo đỏ CHỈ hiển thị ở /campaigns/overview
          (showBadgeWt=true). Trong tab Cockpit /affiliate-offers/[id], băng này đã lên
          Summary strip của list `/affiliate-offers` (D19 · N1b-1 · KT/K2b đổi tên).
          §4.5b: "BỎ đúng 2: W01 + W09". */}
      {showBadgeWt && (
        <div className="rounded-lg border p-3.5 flex gap-2.5 items-center flex-wrap text-[12.5px]">
          {inv1.unresolvedCids.length > 0 ? (
            <>
              <span aria-hidden="true" className="text-data-neg font-bold"><Icon name="warning" size={14} /></span>
              <b className="text-primary">
                INV-1 · {inv1.unresolvedCids.length} CID chưa gán ref trong workspace này · {fmtUsd(inv1.unresolvedUsd)} chưa vào dự án nào
              </b>
              <span className="text-secondary">
                (backfill để affiliateOfferId NULL — xem scripts/reports/inv1-violations-*.csv · SYSTEM viewMode=&apos;all&apos; sẽ thấy tổng toàn hệ khác số này)
              </span>
              <span aria-hidden="true" className="font-mono text-[11px] bg-surface-sunken text-secondary px-1.5 py-0.5 rounded ml-auto">
                W09
              </span>
            </>
          ) : (
            <>
              <span aria-hidden="true" className="text-data-pos"><Icon name="check" size={14} /></span>
              <b className="text-primary">Không có CID chưa gán ref trong workspace này</b>
              <span className="text-secondary">(<code>unresolvedCids</code> rỗng · tổng theo ref = tổng workspace này)</span>
              <span aria-hidden="true" className="font-mono text-[11px] bg-surface-sunken text-secondary px-1.5 py-0.5 rounded ml-auto">
                W09
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
