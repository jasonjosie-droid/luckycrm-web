'use client';

// W6 · Commission Received hero (big · row 1 col 1 of headline 2x2 grid).
// K-DASH-V2-HEADLINE (D371 spec parity + D374 Q-a amber sibling) restructure:
// - Retired inner --cat-orange-stroke hero band (D333 clause 1 large-text allowlist
//   no longer needed · value now on paper gradient at accent-800 #4c1d95 which clears
//   4.5 CR outright without a band).
// - Card border → violet-200 #ddd6fe (Flag 1 unified hover-friendly border).
// - Card background → 135° linear gradient white → violet-100-tinted #f3edfe.
// - Value 34px · font-weight 650 · line-height 1.15 · letter-spacing -0.02em · tabular-nums.
// - Delta chip baseline-aligned with value (green +Δ · red −Δ · neutral null).
// - Period text below value row (prev-mode only · derived from w6.prevRange; current-mode
//   period text deferred per Q-c: derive requires timeframe prop from parent which is
//   K-DASH-V2-SHELL scope · consumer wiring lands in a follow-up).
// - Sub-metrics row (Total/Approved/Pending) rendered ONLY in prev-mode per Q-b phán
//   (current-mode variant DROPPED per spec §11 bit-perfect).
// - Gateway breakdown (PayPal/Wise/Payoneer/Crypto) DROPPED per Ambig-2 phán · lives in
//   Commission detail page.
// - ROI-1 removed from sub-line (spec Top Offers scope).
// - Sparkline: inline SVG polyline+polygon · fixed decorative per Q-d phán.
// - Count-up: requestAnimationFrame 950ms easeOutCubic · reduced-motion respected.
// - v2fade entrance: 0.45s ease-out 0.1s backwards.
// D332 mode-aware label preserved: 'Commission Received' (prev) vs 'Commission' (current).
// D142 null-safe fmtUsd preserved. K2b-v2-FIX defensive coerce preserved in formatPeriodLabel.

import { useEffect, useState } from 'react';
import type { HeroW6, DataHealth } from '@/lib/dashboard/types';
import type { TimeframeRange } from '@/lib/dashboard/timeframe';
import { fmtUsd, fmtPctSigned } from '../format';
import DataHealthChip from './DataHealthChip';
import { Icon } from '@/components/shell/icons';

// K2b-v2-FIX (29/08 · workflow multi-agent w7ff03uu8 HIGH confidence):
// prevRange xuyên `unstable_cache` (fetch-data.ts:9) + biên client bị serialize
// Date → ISO string. Coerce `instanceof Date ? x : new Date(x)` at CLIENT.
export function formatPeriodLabel(range: TimeframeRange | { fromDate: Date; toDate: Date }): string {
  const from = range.fromDate instanceof Date ? range.fromDate : new Date(range.fromDate as unknown as string);
  const to = range.toDate instanceof Date ? range.toDate : new Date(range.toDate as unknown as string);
  const fY = from.getUTCFullYear();
  const fM = from.getUTCMonth() + 1;
  const tY = to.getUTCFullYear();
  const tM = to.getUTCMonth() + 1;
  if (fY === tY && fM === tM) return `Tháng ${fM}/${fY}`;
  if (fY === tY) return `Tháng ${fM}-${tM}/${fY}`;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return `${iso(from)} → ${iso(to)}`;
}

export default function HeroBigW6({
  w6,
  dataHealth,
  prevAbs,
}: {
  w6: HeroW6;
  dataHealth: DataHealth;
  prevAbs?: number | null;
}) {
  const [mode, setMode] = useState<'prev' | 'current'>('prev');
  const [p, setP] = useState(0);

  const showChip = w6.commissionUsd === 0 && dataHealth.commissionEntriesNonUsd > 0;
  const showPrev = prevAbs != null;
  const isPrevMode = mode === 'prev';
  const headlineUsd = isPrevMode ? (w6.receivedUsd ?? null) : w6.commissionUsd;
  const headlineLabel = isPrevMode ? 'Commission Received' : 'Commission';

  const periodLabel =
    isPrevMode && w6.prevRange?.from && w6.prevRange?.to
      ? formatPeriodLabel({
          fromDate: new Date(w6.prevRange.from),
          toDate: new Date(w6.prevRange.to),
        })
      : null;

  // Count-up · rAF · 950ms · easeOutCubic · reduced-motion respected.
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
  }, [mode]);

  const displayHeadlineUsd = headlineUsd == null ? null : headlineUsd * p;
  const deltaPct = w6.delta30dPct;
  const deltaPctSign = deltaPct == null ? null : deltaPct >= 0 ? 'pos' : 'neg';
  const chipBg = deltaPctSign === 'pos' ? 'var(--status-good-bg)' : deltaPctSign === 'neg' ? 'var(--status-bad-bg)' : 'var(--surface-layout)';
  const chipFg = deltaPctSign === 'pos' ? 'var(--status-good-fg)' : deltaPctSign === 'neg' ? 'var(--status-bad-fg)' : 'var(--fg-subtle)';

  return (
    <article
      data-hero="w6"
      aria-labelledby="w6-label"
      className="rounded-box p-5 min-h-[150px] flex flex-col gap-3"
      style={{
        background: 'linear-gradient(135deg, var(--surface-container) 30%, var(--action-quiet-bg) 100%)',
        border: '1px solid var(--action-quiet-bg-strong)',
        transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
        animation: 'v2fade 0.45s ease-out 0.1s backwards',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = '0 10px 28px rgba(24,24,27,0.08)';
        e.currentTarget.style.borderColor = 'var(--action-quiet-bg-strong)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.borderColor = 'var(--action-quiet-bg-strong)';
      }}
    >
      {/* Header · label + toggle */}
      <div className="flex items-start justify-between gap-2">
        <div id="w6-label" className="text-[11px] uppercase tracking-wide text-secondary flex items-center gap-1.5">
          <Icon name="card_giftcard" size={15} /> {headlineLabel}
        </div>
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'prev' ? 'current' : 'prev'))}
          className="text-[11px] font-medium text-[var(--link-fg)] hover:underline whitespace-nowrap"
          aria-label={isPrevMode ? 'Xem đúng kỳ đang chọn' : 'Về kỳ mặc định (dịch lùi 1 tháng)'}
        >
          {isPrevMode ? 'Xem đúng kỳ' : 'Về kỳ mặc định'}
        </button>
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
            color: 'var(--action-quiet-fg)',
          }}
        >
          {fmtUsd(displayHeadlineUsd)}
        </div>
        {deltaPct != null && (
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
            {fmtPctSigned(deltaPct)} vs kỳ trước
            {showPrev ? ` (${fmtUsd(prevAbs)})` : ''}
          </span>
        )}
      </div>

      {/* Period text · prev-mode only (current-mode timeframe derivation deferred to shell wiring per Q-c) */}
      {periodLabel && (
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{periodLabel}</div>
      )}

      {/* Sub-metrics · prev-mode only (Q-b phán · drop current-mode variant per spec §11) */}
      {isPrevMode && (
        <div className="flex flex-col sm:flex-row flex-wrap gap-x-3 gap-y-1 text-[11px] text-secondary">
          <span>Total <span className="tabular-nums text-primary">{fmtUsd(w6.totalUsd ?? null)}</span></span>
          <span aria-label="Approved">Approved <span className="tabular-nums text-primary">{fmtUsd(w6.approvedUsd ?? null)}</span></span>
          <span aria-label="Pending">Pending <span className="tabular-nums text-primary">{fmtUsd(w6.pendingUsd ?? null)}</span></span>
        </div>
      )}

      {/* Sparkline · violet · fixed decorative per Q-d phán · D371 spec §headline-commission §8 */}
      <svg
        viewBox="0 0 200 36"
        preserveAspectRatio="none"
        style={{ width: '100%', height: 36, display: 'block' }}
        aria-hidden="true"
      >
        <polygon
          points="0,30 28,26 56,28 84,20 112,22 140,12 168,14 200,6 200,36 0,36"
          fill="var(--action-quiet-bg)"
          opacity="0.55"
        />
        <polyline
          points="0,30 28,26 56,28 84,20 112,22 140,12 168,14 200,6"
          fill="none"
          stroke="var(--c-chrome-en)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showChip && (
        <DataHealthChip
          nonUsdCount={dataHealth.commissionEntriesNonUsd}
          entity="commission"
          href="/commission"
        />
      )}
    </article>
  );
}
