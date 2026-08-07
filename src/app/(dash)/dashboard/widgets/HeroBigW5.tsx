// W5 · Net Profit hero (big). Warm orange gradient. Breakdown row shows
// +Commission -Pay -Tax&Fee -OpCost per mockup.

import type { HeroW5 } from '@/lib/dashboard/types';
import { fmtUsd, fmtDeltaUsd } from '../format';

// Phase D · optional prop `comparePrev` = net profit kỳ trước (từ
// payload.compare.money.pnlAccrual). Chỉ hiện dòng phụ khi có mặt; nếu vắng,
// layout giữ y nguyên (KHÔNG chừa chỗ trống).
export default function HeroBigW5({ w5, comparePrev }: { w5: HeroW5; comparePrev?: number | null }) {
  const currentNet = w5.netProfitUsd;
  const showCompare = comparePrev != null && currentNet != null;
  const delta = showCompare ? currentNet - comparePrev : null;
  const pct = showCompare && comparePrev !== 0 ? ((currentNet - comparePrev) / Math.abs(comparePrev)) * 100 : null;

  return (
    <article
      aria-labelledby="w5-label"
      className="rounded-xl p-5 min-h-[150px] text-white bg-gradient-to-br from-dash-accent to-dash-accent-2 flex flex-col"
    >
      <div id="w5-label" className="text-[11px] uppercase tracking-wider text-white/90 mb-2">
        <span aria-hidden>📈</span> Net Profit · Business (ROI-3)
      </div>
      <div className="text-[34px] leading-tight font-semibold tabular-nums">{fmtUsd(currentNet)}</div>
      <div className="text-xs text-white/85 mt-1.5">
        {/* L-2b · marginPct nullable when caller lacks money visibility (widget
             is hidden at shell level; guard added for type-safety belt-and-braces). */}
        Margin {w5.marginPct == null ? '—' : `${w5.marginPct.toFixed(2)}%`}
        {' · '}
        {fmtDeltaUsd(w5.delta30dUsd)} vs 30d
      </div>
      {showCompare ? (
        <div className="text-[11px] text-white/85 mt-1 tabular-nums">
          {(delta ?? 0) >= 0 ? '↑' : '↓'} {fmtDeltaUsd(delta)}
          {pct != null ? ` (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)` : ''}
          {' vs kỳ trước ('}{fmtUsd(comparePrev)}{')'}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-x-3.5 gap-y-1 mt-2.5 text-[11px] text-white/80">
        <span>+ Commission {fmtUsd(w5.breakdown.commissionUsd)}</span>
        <span>− Pay {fmtUsd(w5.breakdown.totalPayUsd)}</span>
        <span>− Fee {fmtUsd(w5.breakdown.gatewayFeeUsd)}</span>
        <span>− OpCost {fmtUsd(w5.breakdown.opCostUsd)}</span>
      </div>
    </article>
  );
}
