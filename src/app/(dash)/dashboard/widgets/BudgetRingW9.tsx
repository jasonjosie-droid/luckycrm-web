// W9 · "Total Bonus" ring. SVG donut với stroke-dasharray driven từ pct.
// K8b · D31b (2026-08-14) → K8b-FIX-1 (2026-08-15) — Thang màu ĐẢO đúng
// bản chất D31b: Total Bonus = khuyến mãi Google đã xác nhận, không tồn
// tại mức "xấu". Chọn thang 1 CHIỀU 2 mức (không phải 3-tier warn):
//   • ≥30% → good (khuyến mãi đáng kể — Google cấp credit rõ rệt)
//   • <30% → neutral (chưa được cấp nhiều — không cảnh báo, chỉ là bình
//                     thường; ngưỡng conservative để không tô noise của
//                     CID mới có <10% bonus)
// KHÔNG dùng 3-tier good/warn/bad: mức giữa (30-70%) trong design system
// thường tone = "warn" (amber) — semantic đây không có "cần cảnh báo" khi
// ở mức 50% khuyến mãi. Dùng 2 tier tránh mislead thang màu warning.
// Biểu tượng đổi `warning` → `card_giftcard` (Material Symbols · slot
// "Finance / money surface" trong icons.tsx) — semantic khớp bản chất.
//
// Props giữ tên legacy (`budgetEffPct`, `optBudgetUsd`) — sau FIX-1 giá trị
// đã là unpaidRatioPct/unpaidUsd (DƯƠNG). Không rename để tránh phá call site
// cùng release; sẽ dọn ở release tới cùng deprecated aliases.

import { fmtUsd } from '../format';
import { Icon } from '@/components/shell/icons';

export default function BudgetRingW9({
  budgetEffPct,
  optBudgetUsd,
  netCostWorkspaceUsd,
}: {
  budgetEffPct: number;
  optBudgetUsd: number;
  netCostWorkspaceUsd: number;
}) {
  const CIRC = 2 * Math.PI * 40; // ≈ 251.33
  const clamped = Math.max(0, Math.min(100, budgetEffPct));
  const dash = (CIRC * clamped) / 100;
  const rem = CIRC - dash;
  // K8b-FIX-1 · thang 1 chiều 2 mức: ≥30% good (có credit đáng kể) · <30% neutral (chưa nhiều).
  const ringStroke = clamped >= 30 ? 'var(--badge-good-bg)' : 'var(--surface-sunken)';
  return (
    <article className="bg-surface-panel border border-decorative rounded-xl p-3 min-h-[110px] flex flex-col items-center gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5 self-start">
        <Icon name="card_giftcard" size={12} /> Total Bonus
      </div>
      <svg
        role="img"
        aria-labelledby="w9-donut-title"
        viewBox="0 0 100 100"
        className="w-[80px] h-[80px]"
      >
        <title id="w9-donut-title">Total Bonus {clamped.toFixed(1)}%</title>
        <circle cx="50" cy="50" r="40" fill="none" stroke='var(--surface-sunken)' strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke={ringStroke}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash.toFixed(2)} ${rem.toFixed(2)}`}
          transform="rotate(-90 50 50)"
        />
        <text x="50" y="52" textAnchor="middle" fontSize="17" fill="var(--text-primary)" fontWeight="700">
          {clamped.toFixed(1)}%
        </text>
        <text x="50" y="66" textAnchor="middle" fontSize="6.5" fill="var(--text-secondary)">bonus</text>
        {/* K8b-FIX-1: giữ text nhãn "bonus" (không phải "nợ"), thang màu đảo. */}
      </svg>
      <div className="text-[11px] text-secondary text-center tabular-nums">
        {fmtUsd(optBudgetUsd)} / {fmtUsd(netCostWorkspaceUsd)}
      </div>
    </article>
  );
}
