// W5 · Net Profit hero (big). Warm orange gradient. Breakdown row shows
// +Commission -Pay -Tax&Fee -OpCost per mockup.
//
// Phase E (2026-08-07 · dọn Δ · A) · MỘT dòng Δ duy nhất, nhãn "vs kỳ trước"
// (nhãn cũ mang chữ 30d là di sản sai từ trước Phase A · S1). Khi user tick
// ?cmp và payload cung cấp `prevAbs` (giá trị tuyệt đối `netProfitPrev` CÙNG
// HỆ với `delta30dUsd` — fetch-data.ts:942 & :944), NỐI vào dòng Δ gốc:
//     "−$40k vs kỳ trước ($12k)"
// Không có `prevAbs` → dòng Δ hiện như cũ, không dấu vết.
// KHÔNG dùng `compare.money.pnlAccrual` (hệ dồn tích Accrual) để nối — khác
// hệ với `delta30dUsd` = vi phạm CANON §5 (số nhìn thấy không nhất quán công
// thức nội bộ).

import type { HeroW5 } from '@/lib/dashboard/types';
import { fmtUsd, fmtDeltaUsd } from '../format';

export default function HeroBigW5({ w5, prevAbs }: { w5: HeroW5; prevAbs?: number | null }) {
  const showPrev = prevAbs != null;
  return (
    <article
      aria-labelledby="w5-label"
      className="rounded-xl p-5 min-h-[150px] text-white bg-gradient-to-br from-dash-accent to-dash-accent-2 flex flex-col"
    >
      <div id="w5-label" className="text-[11px] uppercase tracking-wider text-white/90 mb-2">
        <span aria-hidden>📈</span> Net Profit · Business (ROI-3)
      </div>
      <div className="text-[34px] leading-tight font-semibold tabular-nums">{fmtUsd(w5.netProfitUsd)}</div>
      <div className="text-xs text-white/85 mt-1.5">
        {/* L-2b · marginPct nullable when caller lacks money visibility (widget
             is hidden at shell level; guard added for type-safety belt-and-braces). */}
        Margin {w5.marginPct == null ? '—' : `${w5.marginPct.toFixed(2)}%`}
        {' · '}
        {fmtDeltaUsd(w5.delta30dUsd)} vs kỳ trước
        {showPrev ? ` (${fmtUsd(prevAbs)})` : ''}
      </div>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1 mt-2.5 text-[11px] text-white/80">
        <span>+ Commission {fmtUsd(w5.breakdown.commissionUsd)}</span>
        <span>− Pay {fmtUsd(w5.breakdown.totalPayUsd)}</span>
        <span>− Fee {fmtUsd(w5.breakdown.gatewayFeeUsd)}</span>
        <span>− OpCost {fmtUsd(w5.breakdown.opCostUsd)}</span>
      </div>
    </article>
  );
}
