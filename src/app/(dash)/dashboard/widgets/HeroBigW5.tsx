'use client';

// W5 · Net Profit · Business hero (big · row 1 col 2 of headline 2x2 grid).
// K-DASH-V2-HEADLINE (D371 spec parity) restructure:
// - Retired inner --cat-green-stroke hero band (D333 clause 1 no longer needed).
// - Card border → emerald-200 #a7f3d0 (mint pair for row 1 hue diversity).
// - Card background → 135° linear gradient white → mint-100-tinted #e9f9f2.
// - Value 34px · font-weight 650 · line-height 1.15 · letter-spacing -0.02em · tabular-nums
//   at emerald-800 #065f46 (paper safe · clears 4.5 CR without band).
// - Delta chip baseline-aligned with value (green +Δ · red −Δ) with ↑/↓ arrow prefix.
// - Margin subtitle on own line (was inline · separated per spec §headline-np §11).
// - Breakdown row (Commission/Pay/Fee/OpCost) preserved · restyled 12px/16 gap/tabular-nums.
// - Sparkline: inline SVG polyline+polygon · fixed decorative per Q-d phán.
// - Count-up: requestAnimationFrame 950ms easeOutCubic · reduced-motion respected.
// - v2fade entrance: 0.45s ease-out 0.15s backwards (cascade offset from W6).
//
// LEGACY: green band retired at K-DASH-V2-HEADLINE per D371; VN-diacritic S-19 5.5
// constraint on the retired band (white 5.48 CR miss-by-0.02) no longer binds — no
// more colored band exists to place VN text on. Value now on paper gradient at
// emerald-800 which passes 4.5 English + 5.5 VI outright. FIX-E rule still holds:
// KHÔNG hiện giá trị tuyệt đối kỳ trước (netProfitPrev trộn 3 hệ).
// D142 null-safe fmtUsd preserved.

import { useEffect, useState } from 'react';
import type { HeroW5 } from '@/lib/dashboard/types';
import { fmtUsd, fmtDeltaUsd } from '../format';
import { Icon } from '@/components/shell/icons';

export default function HeroBigW5({ w5 }: { w5: HeroW5 }) {
  const [p, setP] = useState(0);

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { setP(1); return; }
    const t0 = performance.now();
    const dur = 950;
    let raf: number;
    const step = (t: number) => {
      const raw = Math.min(1, (t - t0) / dur);
      setP(1 - Math.pow(1 - raw, 3));
      if (raw < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const displayNetProfit = w5.netProfitUsd == null ? null : w5.netProfitUsd * p;
  const deltaUsd = w5.delta30dUsd;
  const deltaSign = deltaUsd == null ? null : deltaUsd >= 0 ? 'pos' : 'neg';
  const chipBg = deltaSign === 'pos' ? 'var(--status-good-bg)' : deltaSign === 'neg' ? 'var(--status-bad-bg)' : 'var(--surface-layout)';
  const chipFg = deltaSign === 'pos' ? 'var(--status-good-fg)' : deltaSign === 'neg' ? 'var(--status-bad-fg)' : 'var(--fg-subtle)';
  const arrow = deltaSign === 'pos' ? '↑ ' : deltaSign === 'neg' ? '↓ ' : '';

  return (
    <article
      data-hero="w5"
      aria-labelledby="w5-label"
      className="rounded-box p-5 min-h-[150px] flex flex-col gap-3"
      style={{
        background: 'linear-gradient(135deg, var(--surface-container) 30%, var(--cat-green-subtle) 100%)',
        border: '1px solid var(--cat-green-emphasized)',
        transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
        animation: 'v2fade 0.45s ease-out 0.15s backwards',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 10px 28px rgba(24,24,27,0.08)';
        e.currentTarget.style.borderColor = 'var(--action-quiet-bg-strong)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.borderColor = 'var(--cat-green-emphasized)';
      }}
    >
      <div id="w5-label" className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
        <Icon name="trending_up" size={15} /> Net Profit · Business
      </div>

      {/* Value + delta chip row · baseline-aligned */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <div
          data-headline-value
          className="tabular-nums"
          style={{
            fontSize: 34,
            lineHeight: 1.15,
            fontWeight: 650,
            letterSpacing: '-0.02em',
            color: 'var(--cat-green-fg)',
          }}
        >
          {fmtUsd(displayNetProfit)}
        </div>
        {deltaUsd != null && (
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: chipFg,
              background: chipBg,
              padding: '2px 8px',
              borderRadius: 999,
            }}
          >
            {arrow}{fmtDeltaUsd(deltaUsd)} vs kỳ trước
          </span>
        )}
      </div>

      {/* Margin subtitle on own line */}
      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
        Margin {w5.marginPct == null ? '—' : `${w5.marginPct.toFixed(2)}%`}
      </div>

      {/* Breakdown row · 4 items · paper */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          columnGap: 16,
          rowGap: 4,
          fontSize: 12,
          color: 'var(--text-secondary)',
        }}
      >
        <span>+ Commission <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtUsd(w5.breakdown.commissionUsd)}</span></span>
        <span>− Pay <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtUsd(w5.breakdown.totalPayUsd)}</span></span>
        <span>− Fee <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtUsd(w5.breakdown.gatewayFeeUsd)}</span></span>
        <span>− OpCost <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtUsd(w5.breakdown.opCostUsd)}</span></span>
      </div>

      {/* Sparkline · mint · fixed decorative per Q-d phán · D371 spec §headline-np §8 */}
      <svg
        viewBox="0 0 200 36"
        preserveAspectRatio="none"
        style={{ width: '100%', height: 36, display: 'block' }}
        aria-hidden="true"
      >
        <polygon
          points="0,28 28,24 56,30 84,22 112,16 140,18 168,10 200,8 200,36 0,36"
          fill="var(--cat-green-subtle)"
          opacity="0.5"
        />
        <polyline
          points="0,28 28,24 56,30 84,22 112,16 140,18 168,10 200,8"
          fill="none"
          stroke="var(--cat-green-solid)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </article>
  );
}
