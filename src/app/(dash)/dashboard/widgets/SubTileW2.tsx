'use client';

// W2-sub · Total Ads headline card (row 2 col 2 of headline 2x2 grid · AMBER family · D374).
// K-DASH-V2-HEADLINE (D371 spec parity + D374 slot 6 consumer):
// - AMBER FAMILY SWITCH: was --cat-violet (K-DASH-HEADLINE D323 era) → --cat-amber (D374 slot 6).
//   SubTileW2 is the SOLE consumer of --cat-amber-* per D374 GUARD (identity discipline
//   K-PALETTE-ROOT S-15..S-18 · other consumers require MASTER phán).
// - Card border → amber-200 #fde68a · gradient wash white → amber-100-tinted #fdf3e3.
// - Value 26px (row 2) · 650 weight · -0.015em · line-height 1.2 · neutral #18181b.
// - Delta chip (green +Δ · red −Δ · neutral null · weight 500 for null · 600 for signed per spec §2).
// - Subtitle "N CID active" on own line (drop "vs kỳ trước" per spec §headline-ads bit-perfect).
// - Sparkline: inline SVG polyline+polygon · fixed decorative amber stroke #d97706 per Q-d phán.
// - Count-up: requestAnimationFrame 950ms easeOutCubic · reduced-motion respected.
// - v2fade entrance: 0.45s ease-out 0.25s backwards (cascade last · 4th card).
//
// D374 CR (WCAG-verified at cook time · Q-a phán option (i)):
//   --cat-amber-text #92400e on --cat-amber-fill #fef3c7 = 6.37:1 PASS S-19 5.5 VN
//   --cat-amber-text on --surface-page #fafafa = 6.79:1 PASS
//   --cat-amber-stroke #d97706 sparkline on paper = 3.05:1 non-text PASS 3.0
// This widget uses neutral #18181b for the 26px value (16.12 CR on gradient wash) ·
// amber stroke ONLY for sparkline decoration · amber-200 for border ONLY (non-text 3+).
//
// Phase E null-safe delta30dPct preserved · MONEY_LABELS.totalAds.label preserved.

import { useEffect, useState } from 'react';
import { fmtUsd, fmtPctSigned } from '../format';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';

export default function SubTileW2({
  netCostWorkspaceUsd,
  delta30dPct,
  activeCid,
}: {
  netCostWorkspaceUsd: number;
  delta30dPct: number | null;
  activeCid: number;
}) {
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

  const displayCost = netCostWorkspaceUsd == null ? null : netCostWorkspaceUsd * p;
  const deltaPctSign = delta30dPct == null ? null : delta30dPct >= 0 ? 'pos' : 'neg';
  const chipBg = deltaPctSign === 'pos' ? 'var(--status-good-bg)' : deltaPctSign === 'neg' ? 'var(--status-bad-bg)' : 'var(--surface-layout)';
  const chipFg = deltaPctSign === 'pos' ? 'var(--status-good-fg)' : deltaPctSign === 'neg' ? 'var(--status-bad-fg)' : 'var(--fg-subtle)';
  const chipWeight = deltaPctSign == null ? 500 : 600;

  return (
    <article
      data-sub="w2"
      className="rounded-box min-h-[150px] flex flex-col gap-1.5"
      style={{
        padding: '20px 22px',
        background: 'linear-gradient(135deg, var(--surface-container) 40%, var(--cat-amber-fill) 100%)',
        border: '1px solid var(--cat-amber-border)',
        transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
        animation: 'v2fade 0.45s ease-out 0.25s backwards',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 10px 28px rgba(24,24,27,0.08)';
        e.currentTarget.style.borderColor = 'var(--action-quiet-bg-strong)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.borderColor = 'var(--cat-amber-border)';
      }}
    >
      <div className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
        <Icon name="attach_money" size={15} /> {MONEY_LABELS.totalAds.label}
      </div>

      {/* Value + delta chip · baseline-aligned */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <div
          data-headline-value
          className="tabular-nums"
          style={{
            fontSize: 26,
            lineHeight: 1.2,
            fontWeight: 650,
            letterSpacing: '-0.015em',
            color: 'var(--text-primary)',
          }}
        >
          {fmtUsd(displayCost)}
        </div>
        <span
          style={{
            fontSize: 11,
            fontWeight: chipWeight,
            color: chipFg,
            background: chipBg,
            padding: '2px 8px',
            borderRadius: 999,
          }}
        >
          {delta30dPct == null ? '—' : fmtPctSigned(delta30dPct)}
        </span>
      </div>

      {/* Subtitle · own line · N CID active (drop "vs kỳ trước" per spec bit-perfect) */}
      <div className="text-xs text-secondary">{activeCid} CID active</div>

      {/* Sparkline · AMBER · fixed decorative per Q-d phán · D371 spec §headline-ads §8 · D374 slot 6 consumer */}
      <svg
        viewBox="0 0 200 30"
        preserveAspectRatio="none"
        style={{ width: '100%', height: 30, display: 'block', marginTop: 4 }}
        aria-hidden="true"
      >
        <polygon
          points="0,20 28,23 56,17 84,19 112,12 140,15 168,9 200,11 200,30 0,30"
          fill="var(--cat-amber-fill)"
          opacity="0.75"
        />
        <polyline
          points="0,20 28,23 56,17 84,19 112,12 140,15 168,9 200,11"
          fill="none"
          stroke="var(--cat-amber-stroke)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </article>
  );
}
