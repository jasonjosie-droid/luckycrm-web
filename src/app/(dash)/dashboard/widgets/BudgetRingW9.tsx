// W9 · Budget Efficiency ring. SVG donut with data-driven stroke-dasharray
// (attribute, not inline style — passes Rule D grep gate). SVG has <title>
// for a11y per WCAG (P6).

import { fmtUsd } from '../format';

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
  return (
    <article className="bg-dash-panel border border-dash-border rounded-xl p-3 min-h-[110px] flex flex-col items-center gap-1.5">
      <div className="text-[11px] uppercase tracking-wide text-dash-muted flex items-center gap-1.5 self-start">
        <span aria-hidden>🎯</span> Budget Efficiency
      </div>
      <svg
        role="img"
        aria-labelledby="w9-donut-title"
        viewBox="0 0 100 100"
        className="w-[80px] h-[80px]"
      >
        <title id="w9-donut-title">Budget efficiency {clamped.toFixed(1)}% saved</title>
        <circle cx="50" cy="50" r="40" fill="none" stroke="#eadfc4" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke="#c8811c"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash.toFixed(2)} ${rem.toFixed(2)}`}
          transform="rotate(-90 50 50)"
        />
        <text x="50" y="52" textAnchor="middle" fontSize="17" fill="#1c1811" fontWeight="700">
          {clamped.toFixed(1)}%
        </text>
        <text x="50" y="66" textAnchor="middle" fontSize="6.5" fill="#7a6c50">saved</text>
      </svg>
      <div className="text-[11px] text-dash-muted text-center tabular-nums">
        {fmtUsd(optBudgetUsd)} / {fmtUsd(totalAdsUsd)}
      </div>
    </article>
  );
}
