// W13 · opCost donut + legend list.
// K-DASH-V2-CHART (2026-09-07 · D371 spec §opcost-donut · paradigm shift):
//   Chip layout retired · replaced with inline SVG donut chart + right-side
//   legend list per Dashboard v2 spec.
//   - Donut: 5 concentric SVG <circle> (track + up to 4 segments) with
//     stroke-dasharray tricks for arc lengths (circumference 2π·40 ≈ 251.33).
//   - Segment colors: violet-700 · amber-600 · cyan-600 · slate-400 (spec
//     §opcost-donut §3 · fixed palette by legend order · categories > 4
//     truncated per spec sample cap).
//   - Center overlay: total USD + "TỔNG CHI" caption.
//   - Legend: 4 rows (dot + name + amount + percent) · right-side · hover
//     background tint.
// RSC-compatible (no client hooks needed for donut render; hover uses CSS).
//
// Preserved: permKey gate (expense === null → return null), DataHealthChip
// when totalUsd=0 && nonUsd>0 signal, empty state fallback.

import type { ExpenseBlock, DataHealth } from '@/lib/dashboard/types';
import { fmtUsd, fmtDate } from '../format';
import DataHealthChip from './DataHealthChip';

// Fixed palette per spec order (slot 1..4). Extra categories beyond 4 are
// truncated per Dashboard v2 sample cap (spec doesn't cover >4 case).
const DONUT_PALETTE = [
  { seg: 'var(--dv2-chart-donut-1)', dot: 'var(--dv2-chart-donut-1)' },
  { seg: 'var(--dv2-chart-donut-2)', dot: 'var(--dv2-chart-donut-2)' },
  { seg: 'var(--dv2-chart-donut-3)', dot: 'var(--dv2-chart-donut-3)' },
  { seg: 'var(--dv2-chart-donut-4)', dot: 'var(--dv2-chart-donut-4)' },
];

const CIRC = 2 * Math.PI * 40; // ≈ 251.327 · circle r=40

export default function ExpenseChipsW13({
  expense,
  dataHealth,
}: {
  expense: ExpenseBlock | null;
  dataHealth: DataHealth;
}) {
  // §K6-β3-b-2 · D226 · permKey gate at embed site.
  if (!expense) return null;

  const showChip = expense.totalUsd === 0 && dataHealth.expenseEntriesNonUsd > 0;
  const cats = expense.byCategory.slice(0, 4);

  // Compute stroke-dasharray + stroke-dashoffset per segment (cumulative).
  let cumOffset = 0;
  const segments = cats.map((c, i) => {
    const arc = c.ratio * CIRC;
    const seg = {
      color: DONUT_PALETTE[i]?.seg ?? 'var(--dv2-chart-donut-4)',
      dotColor: DONUT_PALETTE[i]?.dot ?? 'var(--dv2-chart-donut-4)',
      dashArr: `${arc.toFixed(2)} ${CIRC.toFixed(2)}`,
      offset: (-cumOffset).toFixed(2),
      category: c.category,
      usd: c.usd,
      pct: c.ratio * 100,
    };
    cumOffset += arc;
    return seg;
  });

  const ariaLabel = cats.length > 0
    ? `Biểu đồ chi phí vận hành: ${cats.map((c) => `${c.category} ${(c.ratio * 100).toFixed(1)}% ${fmtUsd(c.usd)}`).join(', ')}`
    : 'Biểu đồ chi phí vận hành: chưa có dữ liệu';

  return (
    <section
      data-widget="w13"
      aria-labelledby="w13-title"
      className="dv2-donut-card"
    >
      <header className="dv2-donut-header">
        <h2 id="w13-title" className="dv2-donut-title">CHI PHÍ VẬN HÀNH (opCost)</h2>
        <span className="dv2-donut-caption">
          Nguồn Treasury · {fmtDate(expense.periodStart)} → {fmtDate(expense.periodEnd)}
        </span>
      </header>

      {cats.length === 0 ? (
        <div className="dv2-donut-empty">Chưa có khoản chi trong kỳ.</div>
      ) : (
        <div className="dv2-donut-body">
          <div className="dv2-donut-plot">
            <svg viewBox="0 0 100 100" className="dv2-donut-svg" role="img" aria-label={ariaLabel}>
              <circle cx="50" cy="50" r="40" className="dv2-donut-track" />
              {segments.map((s, i) => (
                <circle
                  key={i}
                  cx="50" cy="50" r="40"
                  fill="none"
                  stroke={s.color}
                  strokeWidth="13"
                  strokeDasharray={s.dashArr}
                  strokeDashoffset={s.offset}
                />
              ))}
            </svg>
            <div className="dv2-donut-center">
              <span className="dv2-donut-total">{fmtUsd(expense.totalUsd)}</span>
              <span className="dv2-donut-total-label">Tổng chi</span>
            </div>
          </div>
          <div className="dv2-donut-legend">
            {segments.map((s, i) => (
              <div key={s.category} className={i < segments.length - 1 ? 'dv2-donut-row dv2-donut-row-divide' : 'dv2-donut-row'}>
                <span className="dv2-donut-dot" style={{ background: s.dotColor }} aria-hidden="true" />
                <span className="dv2-donut-name">{s.category}</span>
                <span className="dv2-donut-amount">{fmtUsd(s.usd)}</span>
                <span className="dv2-donut-pct">{s.pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showChip && (
        <DataHealthChip
          nonUsdCount={dataHealth.expenseEntriesNonUsd}
          entity="expense"
          href={null}
        />
      )}
    </section>
  );
}
