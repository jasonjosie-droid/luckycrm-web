'use client';

// W3-sub · Total Pay headline card (row 2 col 1 of headline 2x2 grid · rose family).
// K-DASH-V2-HEADLINE (D371 spec parity) restructure:
// - Card border → pink-200 #fbcfe8 · gradient wash white → rose-100-tinted #fdf0f4.
// - Value 26px (row 2 smaller than row 1 hero) · 650 weight · -0.015em · line-height 1.2 · neutral #18181b.
// - Delta chip (green +Δ · red −Δ · neutral null) baseline-aligned with value.
// - Subtitle "vs kỳ trước" on own line (was inline).
// - SOURCE_LABEL moved from visible sub-line to `title` tooltip per Q-e phán · tooltip on card article.
// - Sparkline: inline SVG polyline+polygon · fixed decorative rose stroke #db2777 per Q-d phán.
// - Count-up: requestAnimationFrame 950ms easeOutCubic · reduced-motion respected.
// - v2fade entrance: 0.45s ease-out 0.2s backwards (cascade offset from W5).
// Phase E null-safe delta30dPct preserved · MONEY_LABELS.totalPay.label preserved.

import { useEffect, useState } from 'react';
import { fmtUsd, fmtPctSigned } from '../format';
import { Icon } from '@/components/shell/icons';
import { MONEY_LABELS } from '@/lib/field-registry';

const SOURCE_LABEL: Record<string, string> = {
  PO_CARDS: 'từ PO cards',
  INVOICE: 'từ hoá đơn',
  MIXED: 'hỗn hợp',
};

export default function SubTileW3({
  totalPayUsd,
  delta30dPct,
  source,
}: {
  totalPayUsd: number;
  delta30dPct: number | null;
  source: 'PO_CARDS' | 'INVOICE' | 'MIXED';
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

  const displayPay = totalPayUsd == null ? null : totalPayUsd * p;
  const deltaPctSign = delta30dPct == null ? null : delta30dPct >= 0 ? 'pos' : 'neg';
  const chipBg = deltaPctSign === 'pos' ? 'var(--status-good-bg)' : deltaPctSign === 'neg' ? 'var(--status-bad-bg)' : 'var(--surface-layout)';
  const chipFg = deltaPctSign === 'pos' ? 'var(--status-good-fg)' : deltaPctSign === 'neg' ? 'var(--status-bad-fg)' : 'var(--fg-subtle)';
  const chipWeight = deltaPctSign == null ? 500 : 600;
  const sourceTip = SOURCE_LABEL[source] ?? source;

  return (
    <article
      data-sub="w3"
      title={sourceTip}
      className="rounded-box min-h-[150px] flex flex-col gap-1.5"
      style={{
        padding: '20px 22px',
        background: 'linear-gradient(135deg, var(--surface-container) 40%, var(--cat-rose-subtle) 100%)',
        border: '1px solid var(--cat-rose-muted)',
        transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
        animation: 'v2fade 0.45s ease-out 0.2s backwards',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 10px 28px rgba(24,24,27,0.08)';
        e.currentTarget.style.borderColor = 'var(--action-quiet-bg-strong)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.borderColor = 'var(--cat-rose-muted)';
      }}
    >
      <div className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
        <Icon name="credit_card" size={15} /> {MONEY_LABELS.totalPay.label}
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
          {fmtUsd(displayPay)}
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

      {/* Subtitle · own line */}
      <div className="text-xs text-secondary">vs kỳ trước</div>

      {/* Sparkline · rose · fixed decorative per Q-d phán · D371 spec §headline-pay §8 */}
      <svg
        viewBox="0 0 200 30"
        preserveAspectRatio="none"
        style={{ width: '100%', height: 30, display: 'block', marginTop: 4 }}
        aria-hidden="true"
      >
        <polygon
          points="0,24 28,20 56,22 84,16 112,18 140,10 168,12 200,7 200,30 0,30"
          fill="var(--cat-rose-subtle)"
          opacity="0.7"
        />
        <polyline
          points="0,24 28,20 56,22 84,16 112,18 140,10 168,12 200,7"
          fill="none"
          stroke="var(--cat-rose-solid)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </article>
  );
}
