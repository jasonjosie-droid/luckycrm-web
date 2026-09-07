'use client';

// W8 · Monthly P&L 12-month current-year bar chart.
// K-DASH-V2-HF-α (2026-09-07 · Jason phán · Issue 4): widget renders whatever
// N months the `rows` prop supplies; data source now yields 12 (currentYear
// Jan-Dec) instead of 7 rolling · see fetch-data.ts queryMonthlyPL for window.
// K-DASH-V2-CHART (2026-09-07 · D371 spec §monthly-pl-chart · Flag 4):
//   REWRITE from inline-SVG <rect> bars → div-based bars per Dashboard v2 spec.
//   - Each bar column is a positioned <div> with transform:scaleY animation
//     (v2grow keyframe · 0.6s ease-out · delay staggered 0.35 + i*0.06s ·
//     transform-origin bottom for positive · top for negative).
//   - Prev-period overlay bars: wider fainter <div> rendered BEHIND current
//     bar (uses new `prevNetProfitUsd` field per Ambig-3 schema extension ·
//     null when no prev data).
//   - Hover tooltip: dark <div> follower · onMouseMove computes bar index
//     from cursor X, sets state · tracks month/current/prev formatted.
//   - Zero-line: absolute <div> at zero% top (dynamic per data range).
//   - sr-only <table> sibling: exposes bar data to screen readers (spec §9
//     ARIA · a11y equivalent to SVG title/desc).
// Client component required for tooltip state · was RSC-compatible pre-cook.
//
// L-2b · netProfitUsd + prevNetProfitUsd both nullable · coalesced ?? 0 for
// range math. STAFF payload masks both to null · widget still renders (bars
// collapse to 0-height · empty state fallback for zero-length rows).

import { useRef, useState } from 'react';
import type { MonthlyPLRow } from '@/lib/dashboard/types';
import { fmtMonthShort } from '../format';

function fmtSigned(v: number): string {
  const sign = v < 0 ? '−' : '+';
  return `${sign}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
}

type Tip = { i: number; left: number; month: string; cur: string; prev: string } | null;

export default function MonthlyPLBarsW8({ rows }: { rows: MonthlyPLRow[] }) {
  const chartRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip>(null);

  if (rows.length === 0) {
    return (
      <section
        data-widget="w8"
        aria-labelledby="w8-title"
        className="dv2-chart-card"
      >
        <header className="dv2-chart-header">
          <h2 id="w8-title" className="dv2-chart-title">Monthly P&amp;L</h2>
          <span className="dv2-chart-caption">Commission − Pay − Fee − OpCost · USD</span>
        </header>
        <div className="dv2-chart-empty">Chưa có dữ liệu tháng.</div>
      </section>
    );
  }

  const N = rows.length;
  const values = rows.map((r) => r.netProfitUsd ?? 0);
  const prevs = rows.map((r) => r.prevNetProfitUsd ?? 0);
  const allValues = [...values, ...prevs];
  const maxPos = Math.max(0, ...allValues);
  const maxNeg = Math.min(0, ...allValues);
  const range = Math.max(1, maxPos - maxNeg);
  const zeroPct = (maxPos / range) * 100; // % top of zero line

  const hasPrev = prevs.some((v) => v !== 0);

  const bars = rows.map((r, i) => {
    const v = r.netProfitUsd ?? 0;
    const h = (Math.abs(v) / range) * 100;
    const top = v >= 0 ? zeroPct - h : zeroPct;
    const gv = r.prevNetProfitUsd ?? 0;
    const gH = (Math.abs(gv) / range) * 100;
    const gTop = gv >= 0 ? zeroPct - gH : zeroPct;
    return {
      i,
      v,
      gv,
      top: top.toFixed(2),
      h: h.toFixed(2),
      gTop: gTop.toFixed(2),
      gH: gH.toFixed(2),
      isPos: v >= 0,
      origin: v >= 0 ? '50% 100%' : '50% 0%',
      delay: (0.35 + i * 0.06).toFixed(2) + 's',
      month: r.month,
      valStr: fmtSigned(v),
      prevStr: fmtSigned(gv),
    };
  });

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = chartRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const i = Math.max(0, Math.min(N - 1, Math.floor((x / rect.width) * N)));
    const left = ((i + 0.5) * rect.width) / N;
    const b = bars[i];
    if (!b) return;
    setTip((prev) => (prev?.i === i ? prev : {
      i, left, month: `Tháng ${b.month}`, cur: b.valStr, prev: b.prevStr,
    }));
  }

  function onLeave() { setTip(null); }

  return (
    <section
      data-widget="w8"
      aria-labelledby="w8-title"
      className="dv2-chart-card"
    >
      <header className="dv2-chart-header">
        <h2 id="w8-title" className="dv2-chart-title">Monthly P&amp;L</h2>
        <div className="dv2-chart-legend-group">
          <span className="dv2-chart-legend-item">
            <span className="dv2-chart-legend-swatch dv2-chart-swatch-pos" />
            Kỳ này
          </span>
          {hasPrev && (
            <span className="dv2-chart-legend-item">
              <span className="dv2-chart-legend-swatch dv2-chart-swatch-prev" />
              Kỳ trước
            </span>
          )}
          <span className="dv2-chart-caption">Commission − Pay − Fee − OpCost · USD</span>
        </div>
      </header>

      <div ref={chartRef} onMouseMove={onMove} onMouseLeave={onLeave} className="dv2-chart-plot">
        <div className="dv2-chart-bars">
          <div className="dv2-chart-zeroline" style={{ top: `${zeroPct.toFixed(2)}%` }} />
          {bars.map((b) => (
            <div key={b.i} className="dv2-chart-col">
              {hasPrev && (
                <div
                  className="dv2-chart-prev"
                  style={{ top: `${b.gTop}%`, height: `${b.gH}%` }}
                  aria-hidden="true"
                />
              )}
              <div
                data-chart-bar
                className={b.isPos ? 'dv2-chart-bar dv2-chart-bar-pos' : 'dv2-chart-bar dv2-chart-bar-neg'}
                style={{ top: `${b.top}%`, height: `${b.h}%`, animationDelay: b.delay, transformOrigin: b.origin }}
                aria-hidden="true"
              />
            </div>
          ))}
        </div>

        {tip && (
          <div className="dv2-chart-tip" style={{ left: `${tip.left}px` }} aria-hidden="true">
            <div className="dv2-chart-tip-month">{tip.month}</div>
            <div>Kỳ này <b className="dv2-tabular">{tip.cur}</b></div>
            {hasPrev && (
              <div className="dv2-chart-tip-prev">Kỳ trước <span className="dv2-tabular">{tip.prev}</span></div>
            )}
          </div>
        )}

        <div className="dv2-chart-labels">
          <div className="dv2-chart-values-row">
            {bars.map((b) => (
              <span key={`v-${b.i}`} className={b.isPos ? 'dv2-chart-val dv2-chart-val-pos' : 'dv2-chart-val dv2-chart-val-neg'}>
                {b.valStr}
              </span>
            ))}
          </div>
          <div className="dv2-chart-months-row">
            {bars.map((b) => (
              <span key={`m-${b.i}`} className="dv2-chart-month">{fmtMonthShort(b.month)}</span>
            ))}
          </div>
        </div>

        {/* Screen-reader alternate table (spec §monthly-pl-chart §9 · a11y) */}
        <table className="dv2-sr-only">
          <caption>Monthly P&amp;L across {N} months</caption>
          <thead>
            <tr><th scope="col">Tháng</th><th scope="col">Kỳ này</th>{hasPrev && <th scope="col">Kỳ trước</th>}</tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={`t-${b.i}`}>
                <th scope="row">{fmtMonthShort(b.month)}</th>
                <td>{b.valStr}</td>
                {hasPrev && <td>{b.prevStr}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
