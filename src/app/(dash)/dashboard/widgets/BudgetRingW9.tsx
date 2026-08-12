// W9 · "Nợ chưa trả" ring. SVG donut với stroke-dasharray driven từ pct nợ.
// C3 (2026-08-06 · CANON §4b): NHÃN + MÀU đảo — pct cao = xấu (đang nợ nhiều).
// Props giữ tên legacy (`budgetEffPct`, `optBudgetUsd`) — sau FIX-1 giá trị
// đã là unpaidRatioPct/unpaidUsd (DƯƠNG). Không rename để tránh phá call site
// cùng release; sẽ dọn ở release tới cùng deprecated aliases.

import { fmtUsd } from '../format';
import { Icon } from '@/components/shell/icons';

export default function BudgetRingW9({
  budgetEffPct,
  optBudgetUsd,
  totalAdsUsd,
}: {
  budgetEffPct: number;
  optBudgetUsd: number;
  totalAdsUsd: number;
}) {
  const CIRC = 2 * Math.PI * 40; // ≈ 251.33
  const clamped = Math.max(0, Math.min(100, budgetEffPct));
  const dash = (CIRC * clamped) / 100;
  const rem = CIRC - dash;
  // C3 · màu theo mức nợ: <30% xanh (ít nợ) · 30-70% amber (chú ý) · ≥70% rose (xấu).
  const ringStroke = clamped >= 70 ? 'var(--badge-bad-bg)' : clamped >= 30 ? 'var(--badge-warn-bg)' : 'var(--badge-good-bg)';
  return (
    <article className="bg-surface-panel border border-decorative rounded-xl p-3 min-h-[110px] flex flex-col items-center gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5 self-start">
        <Icon name="warning" size={12} /> Nợ chưa trả
      </div>
      <svg
        role="img"
        aria-labelledby="w9-donut-title"
        viewBox="0 0 100 100"
        className="w-[80px] h-[80px]"
      >
        <title id="w9-donut-title">Nợ chưa trả {clamped.toFixed(1)}% (cao = xấu)</title>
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
        <text x="50" y="66" textAnchor="middle" fontSize="6.5" fill="var(--text-secondary)">nợ</text>
      </svg>
      <div className="text-[11px] text-secondary text-center tabular-nums">
        {fmtUsd(optBudgetUsd)} / {fmtUsd(totalAdsUsd)}
      </div>
    </article>
  );
}
