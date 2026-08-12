// W5 · Net Profit hero (big). Warm orange gradient. Breakdown row shows
// +Commission -Pay -Tax&Fee -OpCost per mockup.
//
// Phase E (2026-08-07 · dọn Δ · A) · MỘT dòng Δ duy nhất, nhãn "vs kỳ trước"
// (nhãn cũ mang chữ 30d là di sản sai từ trước Phase A · S1).
//
// FIX-E (2026-08-07): KHÔNG hiện giá trị tuyệt đối kỳ trước ở W5.
// `netProfitPrev` (fetch-data.ts:942-945) trộn 3 hệ: commissionPrev/gwFeePrev
// theo kỳ trước, `budget.totalPayUsd` LUỸ KẾ (:838), `opCostUsd` KỲ HIỆN TẠI.
// Nó CHỈ hợp lệ trong hiệu số vì totalPayUsd/opCostUsd triệt tiêu ⇒
// delta30dUsd đúng. Phơi tuyệt đối ra UI = số không định nghĩa được, vi phạm
// CANON §5. Payload vẫn có `hero.w5.prevNetProfitUsd` (R3, luôn null sau FIX-E)
// nhưng widget này không đọc.
//
// W6 khác — commissionUsd và commissionPrevUsd đều all-status theo kỳ tương
// ứng, cùng hệ ⇒ HeroBigW6 phơi tuyệt đối HỢP LỆ. Không đụng W6.

import type { HeroW5 } from '@/lib/dashboard/types';
import { fmtUsd, fmtDeltaUsd } from '../format';
import { Icon } from '@/components/shell/icons';

export default function HeroBigW5({ w5 }: { w5: HeroW5 }) {
  return (
    <article
      aria-labelledby="w5-label"
      className="rounded-xl p-5 min-h-[150px] text-white bg-gradient-to-br from-action-primary to-action-primary-hover flex flex-col"
    >
      <div id="w5-label" className="text-[11px] uppercase tracking-wider text-white/90 mb-2 flex items-center gap-1.5">
        <Icon name="trending_up" size={12} /> Net Profit · Business (ROI-3)
      </div>
      <div className="text-[34px] leading-tight font-semibold tabular-nums">{fmtUsd(w5.netProfitUsd)}</div>
      <div className="text-xs text-white/85 mt-1.5">
        {/* L-2b · marginPct nullable when caller lacks money visibility (widget
             is hidden at shell level; guard added for type-safety belt-and-braces). */}
        Margin {w5.marginPct == null ? '—' : `${w5.marginPct.toFixed(2)}%`}
        {' · '}
        {fmtDeltaUsd(w5.delta30dUsd)} vs kỳ trước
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
