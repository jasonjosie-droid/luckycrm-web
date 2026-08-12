// W8 · Monthly P&L bars (7 months rolling). SVG-based rendering so bar
// heights are attribute-driven (not inline style — passes Rule D grep gate).
// Negative months rendered below zero-line with red gradient per mockup.

import type { MonthlyPLRow } from '@/lib/dashboard/types';
import { fmtUsd, fmtMonthShort } from '../format';
import { Icon } from '@/components/shell/icons';

export default function MonthlyPLBarsW8({ rows }: { rows: MonthlyPLRow[] }) {
  // L-2b · netProfitUsd nullable when caller lacks money visibility (widget is
  // hidden at shell level, but coalesce here for type-safety belt-and-braces).
  const values = rows.map((r) => r.netProfitUsd ?? 0);
  const maxPos = Math.max(0, ...values);
  const maxNeg = Math.min(0, ...values);
  const range = Math.max(1, maxPos - maxNeg); // avoid div-by-zero
  const zeroY = maxPos / range;                // fraction from top where 0 sits

  // SVG uses viewBox 0..100 wide × 0..100 tall (percent-like), bars laid out
  // uniformly. All positions expressed as attribute numbers → no inline style.
  const W = 100;
  const H = 100;
  const N = Math.max(1, rows.length);
  const gap = 2;
  const barW = (W - gap * (N - 1)) / N;

  return (
    <section
      aria-labelledby="w8-title"
      className="bg-surface-panel border border-decorative rounded-xl p-4 mb-4"
    >
      <header className="flex justify-between items-center gap-2 flex-wrap mb-3">
        <h2 id="w8-title" className="text-sm font-semibold text-primary inline-flex items-center gap-1.5">
          <Icon name="trending_up" size={14} /> Monthly P&amp;L trend
        </h2>
        <span className="text-[11px] text-secondary">Commission − Pay − Fee − OpCost · USD</span>
      </header>
      {rows.length === 0 ? (
        <div className="h-[220px] flex items-center justify-center text-sm text-secondary">
          Chưa có dữ liệu tháng — rollup cron cần chạy tối thiểu 1 chu kỳ.
        </div>
      ) : (
        <>
          <div className="relative">
            <svg
              role="img"
              aria-labelledby="w8-svg-title"
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="w-full h-[220px] block"
            >
              <title id="w8-svg-title">Net profit trend across 7 months</title>
              <defs>
                <linearGradient id="w8-pos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--action-primary-bg)" />
                  <stop offset="100%" stopColor="var(--badge-warn-bg)" />
                </linearGradient>
                <linearGradient id="w8-neg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--badge-bad-bg)" />
                  <stop offset="100%" stopColor="var(--badge-bad-bg)" />
                </linearGradient>
              </defs>
              {/* Zero line */}
              <line x1="0" x2={W} y1={zeroY * H} y2={zeroY * H} stroke='var(--surface-sunken)' strokeWidth="0.5" />
              {rows.map((r, i) => {
                const np = r.netProfitUsd ?? 0;
                const x = i * (barW + gap);
                const isPos = np >= 0;
                const h = (Math.abs(np) / range) * H;
                const y = isPos ? zeroY * H - h : zeroY * H;
                return (
                  <rect
                    key={r.month}
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx="1"
                    fill={isPos ? 'url(#w8-pos)' : 'url(#w8-neg)'}
                  />
                );
              })}
            </svg>
          </div>
          <div className="grid gap-1 mt-2">
            <ul className="flex justify-between text-[11px] tabular-nums list-none">
              {rows.map((r) => {
                const np = r.netProfitUsd ?? 0;
                return (
                  <li
                    key={`v-${r.month}`}
                    className={`flex-1 text-center ${np >= 0 ? 'text-data-pos' : 'text-data-neg'}`}
                  >
                    {np >= 0 ? '+' : '−'}${Math.abs(Math.round(np)).toLocaleString('en-US')}
                  </li>
                );
              })}
            </ul>
            <ul className="flex justify-between text-[11px] text-secondary list-none">
              {rows.map((r) => (
                <li key={`l-${r.month}`} className="flex-1 text-center">{fmtMonthShort(r.month)}</li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
