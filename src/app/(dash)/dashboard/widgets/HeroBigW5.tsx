// W5 · Net Profit hero (big). Paper card with an inner --cat-green-stroke
// hero band carrying only the 34px number. Label + sub-line + breakdown all
// sit on paper (K-DASH-HEADLINE vế 2 · D333 restructure).
// GROUND CONSTRAINT · --cat-green-stroke may carry digits and Latin ONLY, never Vietnamese text
// — white on it is 5.48 CR, which misses S-19's 5.5 VN diacritic floor by 0.02.
// Today the surviving on-band content is the 34px currency number ($ + digits,
// no diacritics) so the ground is legitimate. Constraint on the ground, stated
// so the next person cannot put a VN label back on it. D327 category triple ·
// MASTER FIX round.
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
      className="rounded-box p-5 min-h-[150px] bg-surface-panel border border-cat-green-stroke flex flex-col gap-3"
    >
      <div id="w5-label" className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
        <Icon name="trending_up" size={12} /> Net Profit · Business
      </div>
      {/* Hero band · 34px semibold number on --cat-green-stroke.
          White text CR = 5.48; clears WCAG 4.5 outright (no allowlist entry
          needed). See file-header note re: VN-diacritic S-19 5.5 miss-by-0.02. */}
      <div className="rounded-selector px-4 py-2 bg-cat-green-stroke">
        <div className="text-[34px] leading-tight font-semibold tabular-nums text-white">{fmtUsd(w5.netProfitUsd)}</div>
      </div>
      {/* Sub-line on paper. */}
      <div className="text-xs text-secondary">
        {/* L-2b · marginPct nullable when caller lacks money visibility (widget
             is hidden at shell level; guard added for type-safety belt-and-braces). */}
        Margin {w5.marginPct == null ? '—' : `${w5.marginPct.toFixed(2)}%`}
        {' · '}
        {fmtDeltaUsd(w5.delta30dUsd)} vs kỳ trước
      </div>
      {/* Breakdown on paper. */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-secondary">
        <span>+ Commission {fmtUsd(w5.breakdown.commissionUsd)}</span>
        <span>− Pay {fmtUsd(w5.breakdown.totalPayUsd)}</span>
        <span>− Fee {fmtUsd(w5.breakdown.gatewayFeeUsd)}</span>
        <span>− OpCost {fmtUsd(w5.breakdown.opCostUsd)}</span>
      </div>
    </article>
  );
}
