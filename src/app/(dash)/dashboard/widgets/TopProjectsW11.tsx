'use client';

// W11 · Top Projects table + W16 aggregate/detail toggle.
// URL param `?tp_mode=agg|detail` sync via router.replace.
// §HF-2 · nguồn cột chi phí đã đổi từ γ (spend accrual per-day) sang
// netCostPeriodUsd (đọc AccountStatementPeriod · D232/D235). Nhãn tạm
// (icon warning) + tooltip "Sẽ khớp sau HF-2" đã gỡ (D207 vế ③ đóng).

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { TopProjectsBlock, TopProjectsMode } from '@/lib/dashboard/types';
import { fmtUsd } from '../format';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';

const MONTH_LABEL_VI = [
  'tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6',
  'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12',
];

export default function TopProjectsW11({
  block,
  activeMode,
  moneyVisible,
}: {
  block: TopProjectsBlock;
  activeMode: TopProjectsMode;
  // L-2c · when false, hide revenue-derived cols (Comm×2 / ROI-1 / Lãi-Lỗ).
  // Spend cols (Pay / Ads) still render — STAFF may view cost side (W1.3).
  // H-i (11/08): Comm split thành 2 cột — cash (đã nhận) + accrual (dự kiến).
  moneyVisible: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();

  function switchMode(next: TopProjectsMode) {
    if (next === activeMode) return;
    const params = new URLSearchParams(search.toString());
    params.set('tp_mode', next === 'AGGREGATE_DOMAIN' ? 'agg' : 'detail');
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  }

  return (
    <section
      aria-labelledby="w11-title"
      className="bg-surface-panel border border-decorative rounded-box mb-4 overflow-hidden"
    >
      <div className="p-4 flex justify-between items-center gap-3 flex-wrap">
        <h2 id="w11-title" className="text-sm font-semibold text-primary inline-flex items-center gap-1.5">
          <Icon name="emoji_events" size={14} /> Top Offers
        </h2>
        <div role="tablist" aria-label="Aggregate mode" className="bg-nav-active p-0.5 rounded-selector inline-flex gap-0.5">
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'AGGREGATE_DOMAIN'}
            data-selected={activeMode === 'AGGREGATE_DOMAIN' ? 'true' : 'false'}
            disabled={pending}
            onClick={() => switchMode('AGGREGATE_DOMAIN')}
            className={
              activeMode === 'AGGREGATE_DOMAIN'
                ? 'min-h-[28px] px-2 text-[11px] rounded bg-white text-link font-semibold'
                : 'min-h-[28px] px-2 text-[11px] rounded text-secondary hover:bg-white/40'
            }
          >
            Aggregate Domain
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'DETAIL_REF'}
            data-selected={activeMode === 'DETAIL_REF' ? 'true' : 'false'}
            disabled={pending}
            onClick={() => switchMode('DETAIL_REF')}
            className={
              activeMode === 'DETAIL_REF'
                ? 'min-h-[28px] px-2 text-[11px] rounded bg-white text-link font-semibold'
                : 'min-h-[28px] px-2 text-[11px] rounded text-secondary hover:bg-white/40'
            }
          >
            Detail Ref
          </button>
        </div>
      </div>
      {block.rows.length === 0 ? (
        <div className="p-6 text-center text-sm text-secondary italic border-t border-subtle">
          Chưa có dữ liệu offer trong kỳ này.
        </div>
      ) : (
        <div className="overflow-x-auto hidden md:block">
          <table className="lp-table w-full text-xs border-collapse">
            <caption className="sr-only">
              Top projects sorted by ads spend, {block.mode === 'AGGREGATE_DOMAIN' ? 'aggregate by domain' : 'detail per ref code'}
            </caption>
            <thead>
              <tr className="bg-surface-raised">
                <th scope="col" className="text-left px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative">Domain</th>
                <th scope="col" className="text-left px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative">Refs</th>
                <th
                  scope="col"
                  className="text-right px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                  title="Đã thanh toán trong các kỳ sao kê nằm trong khoảng đã chọn (đã trừ hoàn tiền)."
                >
                  {MONEY_LABELS.totalPay.label}
                </th>
                {/* §HF-2 · D207 vế ③ đóng · D235 · cột chi phí = Total Ads (netCost
                    của các kỳ sao kê Google chốt), không phải γ spend nữa. */}
                <th
                  scope="col"
                  className="text-right px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                  title="netCost các kỳ sao kê nằm trong khoảng đã chọn — gồm ads cost + tax + fee + adjustment."
                >
                  {MONEY_LABELS.totalAds.label}
                </th>
                {moneyVisible ? (
                  <>
                    {/* [HARD] H-i (11/08) · HAI cột hoa hồng — N4 hai cột lãi 05/08.
                        Overflow-x-auto ở div :79 bảo vệ khỏi tràn ngang màn hẹp.
                        ROI-1 và Lãi/Lỗ TÍNH TRÊN cột "dự kiến" (accrual, cùng
                        hệ với Ads). Title tooltip nói rõ hệ của TỪNG cột — không
                        để người đọc tự đoán (bài học W11 chéo hệ vòng 8fdf159). */}
                    <th scope="col" className="text-right px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                        title={`${MONEY_LABELS.hoaHong.label} đã nhận về ví (RECEIVED-only) — hệ TIỀN MẶT. KHÔNG tham gia phép tính ${MONEY_LABELS.roi.label}-1/Lãi-Lỗ trên bảng.`}>
                      Comm (đã nhận)
                    </th>
                    <th scope="col" className="text-right px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                        title={`${MONEY_LABELS.hoaHong.label} gồm PENDING + APPROVED + RECEIVED — hệ DỒN TÍCH. ${MONEY_LABELS.roi.label}-1 và Lãi/Lỗ tính TRÊN cột này (cùng hệ Ads).`}>
                      Comm (dự kiến)
                    </th>
                    <th scope="col" className="text-right px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                        title="Tính trên cột Comm (dự kiến) / Ads — dồn tích.">
                      ROI-1
                    </th>
                    <th scope="col" className="text-right px-3 py-2 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                        title="Tính trên cột Comm (dự kiến) − Ads — dồn tích. Chưa gồm gwFee/opCost (thuộc L-5).">
                      Lãi/Lỗ
                    </th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r) => {
                // L-2c · roi1/pnlUsd/commissionUsd nullable at payload boundary;
                // header + column gating above already hide them for !moneyVisible.
                const roi = r.roi1 ?? 0;
                const pnl = r.pnlUsd ?? 0;
                const roiCls = roi >= 1 ? 'text-data-pos font-medium' : 'text-data-neg font-medium';
                const pnlCls = pnl >= 0 ? 'text-data-pos font-medium' : 'text-data-neg font-medium';
                // §HF-2 · V3 · truy ngược được (D244 GUARD) — dòng phụ nói
                // hàng gồm mấy kỳ của mấy CID + thiếu bao nhiêu CID + tháng
                // đang chạy nếu có (D251/D253 · nhãn TRÊN HÀNG).
                const runningPart = r.runningMonth
                  ? ` · ${MONTH_LABEL_VI[r.runningMonth.month - 1]} · đang chạy`
                  : '';
                const missingPart = r.missingCidCount > 0
                  ? ` · ${r.missingCidCount} CID thiếu sao kê`
                  : '';
                const traceSubtext = `gồm ${r.statementPeriodCount} kỳ · ${r.statementCidCount} CID${missingPart}${runningPart}`;
                return (
                  <tr key={r.key} className="border-b border-subtle last:border-b-0">
                    <td className="px-3 py-3">
                      <b className="text-primary">{r.landingDomain}</b>
                      <div className="text-[10px] text-secondary mt-0.5">{r.refCodes.length} ref{r.refCodes.length === 1 ? '' : 's'}</div>
                    </td>
                    <td className="px-3 py-3 text-secondary text-[11px] max-w-[240px] truncate" title={r.refCodes.join(' · ')}>
                      {block.mode === 'DETAIL_REF' && r.refCode ? `?${r.refCode}` : r.refCodes.map((c) => `?${c}`).join(' · ')}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-primary">
                      {r.totalPayPeriodUsd == null ? '—' : fmtUsd(r.totalPayPeriodUsd)}
                    </td>
                    {/* §HF-2 · D235 · Total Ads = netCost kỳ. null khi gate
                        `hasPermission('totalAds')` = false (D062/D202) hoặc kỳ
                        thiếu sao kê/rate (D142 · D232). Dòng phụ D244: mỗi
                        con số phải truy được về (cid,năm,tháng). */}
                    <td className="px-3 py-3 text-right tabular-nums text-primary">
                      <div>{r.netCostPeriodUsd == null ? '—' : fmtUsd(r.netCostPeriodUsd)}</div>
                      <div className="text-[10px] text-secondary mt-0.5" title={traceSubtext}>{traceSubtext}</div>
                    </td>
                    {moneyVisible ? (
                      <>
                        <td className="px-3 py-3 text-right tabular-nums text-primary">{fmtUsd(r.commissionUsd)}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-primary">{fmtUsd(r.commissionAccrualUsd)}</td>
                        <td className={'px-3 py-3 text-right tabular-nums ' + roiCls}>{roi.toFixed(2)}x</td>
                        <td className={'px-3 py-3 text-right tabular-nums ' + pnlCls}>{pnl >= 0 ? '+' : '−'}{fmtUsd(Math.abs(pnl)).replace('-', '')}</td>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {block.rows.length > 0 && (
        <ul className="lp-mobile-card-list md:hidden p-3">
          {block.rows.map((r) => {
            const roi = r.roi1 ?? 0;
            const pnl = r.pnlUsd ?? 0;
            const roiCls = roi >= 1 ? 'text-data-pos font-medium' : 'text-data-neg font-medium';
            const pnlCls = pnl >= 0 ? 'text-data-pos font-medium' : 'text-data-neg font-medium';
            const runningPart = r.runningMonth ? ` · ${MONTH_LABEL_VI[r.runningMonth.month - 1]} · đang chạy` : '';
            const missingPart = r.missingCidCount > 0 ? ` · ${r.missingCidCount} CID thiếu sao kê` : '';
            const traceSubtext = `gồm ${r.statementPeriodCount} kỳ · ${r.statementCidCount} CID${missingPart}${runningPart}`;
            return (
              <li key={r.key} className="lp-mobile-card">
                <div className="lp-mobile-card-header">
                  <span>{r.landingDomain}</span>
                  <span className="text-[10px] text-secondary">{r.refCodes.length} ref{r.refCodes.length === 1 ? '' : 's'}</span>
                </div>
                <div className="lp-mobile-card-row lp-mobile-card-row--stack">
                  <span className="lp-mobile-card-label">Refs</span>
                  <span className="text-secondary text-[11px] break-all">
                    {block.mode === 'DETAIL_REF' && r.refCode ? `?${r.refCode}` : r.refCodes.map((c) => `?${c}`).join(' · ')}
                  </span>
                </div>
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">{MONEY_LABELS.totalPay.label}</span>
                  <span className="lp-mobile-card-value tabular-nums">{r.totalPayPeriodUsd == null ? '—' : fmtUsd(r.totalPayPeriodUsd)}</span>
                </div>
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">{MONEY_LABELS.totalAds.label}</span>
                  <span className="lp-mobile-card-value tabular-nums">{r.netCostPeriodUsd == null ? '—' : fmtUsd(r.netCostPeriodUsd)}</span>
                </div>
                <div className="text-[10px] text-secondary" title={traceSubtext}>{traceSubtext}</div>
                {moneyVisible ? (
                  <>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">Comm (đã nhận)</span>
                      <span className="lp-mobile-card-value tabular-nums">{fmtUsd(r.commissionUsd)}</span>
                    </div>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">Comm (dự kiến)</span>
                      <span className="lp-mobile-card-value tabular-nums">{fmtUsd(r.commissionAccrualUsd)}</span>
                    </div>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">ROI-1</span>
                      <span className={'lp-mobile-card-value tabular-nums ' + roiCls}>{roi.toFixed(2)}x</span>
                    </div>
                    <div className="lp-mobile-card-row">
                      <span className="lp-mobile-card-label">Lãi/Lỗ</span>
                      <span className={'lp-mobile-card-value tabular-nums ' + pnlCls}>{pnl >= 0 ? '+' : '−'}{fmtUsd(Math.abs(pnl)).replace('-', '')}</span>
                    </div>
                  </>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
