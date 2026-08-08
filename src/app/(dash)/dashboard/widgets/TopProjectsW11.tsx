'use client';

// W11 · Top Projects table + W16 aggregate/detail toggle.
// URL param `?tp_mode=agg|detail` sync via router.replace.

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import type { TopProjectsBlock, TopProjectsMode } from '@/lib/dashboard/types';
import { fmtUsd } from '../format';

export default function TopProjectsW11({
  block,
  activeMode,
  moneyVisible,
}: {
  block: TopProjectsBlock;
  activeMode: TopProjectsMode;
  // L-2c · when false, hide revenue-derived cols (Comm / ROI-1 / Lãi-Lỗ).
  // Spend cols (Pay / Ads) still render — MEMBER may view cost side (W1.3).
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
      className="bg-dash-panel border border-dash-border rounded-xl mb-4 overflow-hidden"
    >
      <div className="p-4 flex justify-between items-center gap-3 flex-wrap">
        <h2 id="w11-title" className="text-sm font-semibold text-dash-ink-strong">
          <span aria-hidden>🏆</span> Top dự án
        </h2>
        <div role="tablist" aria-label="Aggregate mode" className="bg-dash-pill-bg p-0.5 rounded-md inline-flex gap-0.5">
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'AGGREGATE_DOMAIN'}
            disabled={pending}
            onClick={() => switchMode('AGGREGATE_DOMAIN')}
            className={
              activeMode === 'AGGREGATE_DOMAIN'
                ? 'min-h-[28px] px-2.5 text-[11px] rounded bg-white text-dash-accent-3 font-semibold'
                : 'min-h-[28px] px-2.5 text-[11px] rounded text-dash-muted hover:bg-white/40'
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
                ? 'min-h-[28px] px-2.5 text-[11px] rounded bg-white text-dash-accent-3 font-semibold'
                : 'min-h-[28px] px-2.5 text-[11px] rounded text-dash-muted hover:bg-white/40'
            }
          >
            Detail Ref
          </button>
        </div>
      </div>
      {block.rows.length === 0 ? (
        <div className="p-6 text-center text-sm text-dash-muted italic border-t border-dash-border-soft">
          Chưa có dữ liệu offer trong kỳ. Rollup cron cần chạy tối thiểu 1 chu kỳ.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <caption className="sr-only">
              Top projects sorted by ads spend, {block.mode === 'AGGREGATE_DOMAIN' ? 'aggregate by domain' : 'detail per ref code'}
            </caption>
            <thead>
              <tr className="bg-dash-highlight">
                <th scope="col" className="text-left px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-dash-muted font-medium border-b border-dash-border">Domain</th>
                <th scope="col" className="text-left px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-dash-muted font-medium border-b border-dash-border">Refs</th>
                <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-dash-muted font-medium border-b border-dash-border">Pay</th>
                <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-dash-muted font-medium border-b border-dash-border">Ads</th>
                {moneyVisible ? (
                  <>
                    <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-dash-muted font-medium border-b border-dash-border">Comm</th>
                    <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-dash-muted font-medium border-b border-dash-border">ROI-1</th>
                    <th scope="col" className="text-right px-3.5 py-2.5 text-[11px] uppercase tracking-wide text-dash-muted font-medium border-b border-dash-border">Lãi/Lỗ</th>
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
                const roiCls = roi >= 1 ? 'text-dash-good font-medium' : 'text-dash-bad font-medium';
                const pnlCls = pnl >= 0 ? 'text-dash-good font-medium' : 'text-dash-bad font-medium';
                return (
                  <tr key={r.key} className="border-b border-dash-border-soft last:border-b-0">
                    <td className="px-3.5 py-3">
                      <b className="text-dash-ink-strong">{r.landingDomain}</b>
                      <div className="text-[10px] text-dash-muted mt-0.5">{r.refCodes.length} ref{r.refCodes.length === 1 ? '' : 's'}</div>
                    </td>
                    <td className="px-3.5 py-3 text-dash-muted-2 text-[11px] max-w-[240px] truncate" title={r.refCodes.join(' · ')}>
                      {block.mode === 'DETAIL_REF' && r.refCode ? `?${r.refCode}` : r.refCodes.map((c) => `?${c}`).join(' · ')}
                    </td>
                    <td className="px-3.5 py-3 text-right tabular-nums text-dash-ink">{fmtUsd(r.totalPayUsd)}</td>
                    <td className="px-3.5 py-3 text-right tabular-nums text-dash-ink">{fmtUsd(r.totalAdsUsd)}</td>
                    {moneyVisible ? (
                      <>
                        <td className="px-3.5 py-3 text-right tabular-nums text-dash-ink">{fmtUsd(r.commissionUsd)}</td>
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
