'use client';

// W11 · Top Projects table + W16 aggregate/detail toggle.
// URL param `?tp_mode=agg|detail` sync via router.replace.

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { TopProjectsBlock, TopProjectsMode } from '@/lib/dashboard/types';
import { fmtUsd } from '../format';
import { Icon } from '@/components/shell/icons';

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
      className="bg-surface-panel border border-decorative rounded-xl mb-4 overflow-hidden"
    >
      <div className="p-4 flex justify-between items-center gap-3 flex-wrap">
        <h2 id="w11-title" className="text-sm font-semibold text-primary inline-flex items-center gap-1.5">
          <Icon name="emoji_events" size={14} /> Top Offers
        </h2>
        <div role="tablist" aria-label="Aggregate mode" className="bg-nav-active p-0.5 rounded-md inline-flex gap-0.5">
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'AGGREGATE_DOMAIN'}
            disabled={pending}
            onClick={() => switchMode('AGGREGATE_DOMAIN')}
            className={
              activeMode === 'AGGREGATE_DOMAIN'
                ? 'min-h-[28px] px-2.5 text-[11px] rounded bg-white text-link font-semibold'
                : 'min-h-[28px] px-2.5 text-[11px] rounded text-secondary hover:bg-white/40'
            }
          >
            Aggregate Domain
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'DETAIL_REF'}
            disabled={pending}
            onClick={() => switchMode('DETAIL_REF')}
            className={
              activeMode === 'DETAIL_REF'
                ? 'min-h-[28px] px-2.5 text-[11px] rounded bg-white text-link font-semibold'
                : 'min-h-[28px] px-2.5 text-[11px] rounded text-secondary hover:bg-white/40'
            }
          >
            Detail Ref
          </button>
        </div>
      </div>
      {block.rows.length === 0 ? (
        <div className="p-6 text-center text-sm text-secondary italic border-t border-subtle">
          Chưa có dữ liệu offer trong kỳ. Rollup cron cần chạy tối thiểu 1 chu kỳ.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <caption className="sr-only">
              Top projects sorted by ads spend, {block.mode === 'AGGREGATE_DOMAIN' ? 'aggregate by domain' : 'detail per ref code'}
            </caption>
            <thead>
              <tr className="bg-surface-raised">
                <th scope="col" className="text-left px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative">Domain</th>
                <th scope="col" className="text-left px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative">Refs</th>
                <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative">Pay</th>
                {/* HF-1 D207 vế 2 dieu kien (a) · nhan TAM gamma TopProjects. Tooltip HF-2 khai tu.
                    Dung <Icon name="warning"> thay codepoint · tuan ia/N6 sweep (0 icon codepoint). */}
                <th
                  scope="col"
                  className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                  title="Số này chỉ gồm spend, chưa gồm tax/fee/adj. Sẽ khớp sau HF-2."
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Ads (accrual kỳ) <Icon name="warning" size={12} />
                  </span>
                </th>
                {moneyVisible ? (
                  <>
                    {/* [HARD] H-i (11/08) · HAI cột hoa hồng — N4 hai cột lãi 05/08.
                        Overflow-x-auto ở div :79 bảo vệ khỏi tràn ngang màn hẹp.
                        ROI-1 và Lãi/Lỗ TÍNH TRÊN cột "dự kiến" (accrual, cùng
                        hệ với Ads). Title tooltip nói rõ hệ của TỪNG cột — không
                        để người đọc tự đoán (bài học W11 chéo hệ vòng 8fdf159). */}
                    <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                        title="Hoa hồng đã nhận về ví (RECEIVED-only) — hệ TIỀN MẶT. KHÔNG tham gia phép tính ROI-1/Lãi-Lỗ trên bảng.">
                      Comm (đã nhận)
                    </th>
                    <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                        title="Hoa hồng gồm PENDING + APPROVED + RECEIVED — hệ DỒN TÍCH. ROI-1 và Lãi/Lỗ tính TRÊN cột này (cùng hệ Ads).">
                      Comm (dự kiến)
                    </th>
                    <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
                        title="Tính trên cột Comm (dự kiến) / Ads — dồn tích.">
                      ROI-1
                    </th>
                    <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-secondary font-medium border-b border-decorative"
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
                return (
                  <tr key={r.key} className="border-b border-subtle last:border-b-0">
                    <td className="px-3.5 py-3">
                      <b className="text-primary">{r.landingDomain}</b>
                      <div className="text-[10px] text-secondary mt-0.5">{r.refCodes.length} ref{r.refCodes.length === 1 ? '' : 's'}</div>
                    </td>
                    <td className="px-3.5 py-3 text-secondary text-[11px] max-w-[240px] truncate" title={r.refCodes.join(' · ')}>
                      {block.mode === 'DETAIL_REF' && r.refCode ? `?${r.refCode}` : r.refCodes.map((c) => `?${c}`).join(' · ')}
                    </td>
                    <td className="px-3.5 py-3 text-right tabular-nums text-primary">{fmtUsd(r.totalPayUsd)}</td>
                    {/* HF-1 D207 vế ② điều kiện (a)+(b) · γ figure + tooltip. null khi
                        gate `hasPermission('totalAds')` = false (chống quyền dối · D062/D202). */}
                    <td
                      className="px-3.5 py-3 text-right tabular-nums text-primary"
                      title="Số này chỉ gồm spend, chưa gồm tax/fee/adj. Sẽ khớp sau HF-2."
                    >
                      {r.adsSpendAccrualUsd == null ? '—' : fmtUsd(r.adsSpendAccrualUsd)}
                    </td>
                    {moneyVisible ? (
                      <>
                        <td className="px-3.5 py-3 text-right tabular-nums text-primary">{fmtUsd(r.commissionUsd)}</td>
                        <td className="px-3.5 py-3 text-right tabular-nums text-primary">{fmtUsd(r.commissionAccrualUsd)}</td>
                        <td className={`px-3.5 py-3 text-right tabular-nums ${roiCls}`}>{roi.toFixed(2)}x</td>
                        <td className={`px-3.5 py-3 text-right tabular-nums ${pnlCls}`}>{pnl >= 0 ? '+' : '−'}{fmtUsd(Math.abs(pnl)).replace('-', '')}</td>
                      </>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
