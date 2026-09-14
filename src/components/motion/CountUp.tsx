'use client';

// K-AOD-β · D398 · D148 THỪA KẾ · single rAF count-up implementation for the
// whole app. Consumers: /affiliate-offers/[id]?tab=cockpit hero + 5 KPI cards
// (β) and 4 /dashboard headline widgets (HeroBigW5 · HeroBigW6 · SubTileW2 ·
// SubTileW3 · β DI DỜI from those files' inline rAF loop). Second-copy law
// L-02 (feedback_second_copy_always_drifts) — grep guard in
// tests/kt-aod-beta-countup.test.mjs asserts requestAnimationFrame appears in
// exactly ONE src/** file after this ship.
//
// K-AOD-β-HF3 (2026-09-14 · offer 16 root-cause fix · Master 3 prod-log pin):
// prod digest 604258551 = "Functions cannot be passed directly to Client
// Components". Original API `format: (n) => string` broke the RSC boundary
// when a server component (OfferCockpitView) passed the function down. Fix:
// replace function prop with `formatKind: 'usd' | 'signed-usd' | 'count' |
// 'pct'` string enum — serializable across the RSC boundary. Formatter
// lookup lives INSIDE this client component. 5 consumer sites migrate to
// pass a string instead of a closure.
//
// Motion:
//   easeOutCubic  1 - (1-t)^3
//   prefers-reduced-motion ⇒ set p=1 immediately (no rAF)
//   cancelAnimationFrame on unmount + on value/duration change (leak-safe)

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { fmtPct } from '@/lib/format';
import { fmtUsd, fmtCount } from '@/components/cockpit/CockpitPrimitives';

export type CountUpFormatKind = 'usd' | 'signed-usd' | 'count' | 'pct';

function formatValue(n: number, kind: CountUpFormatKind): string {
  if (kind === 'signed-usd') {
    // Preserve fmtUsd's `−` (U+2212) for negative sign; add explicit `+` for
    // non-negative so the P&L KPI reads `+$4,670` / `−$1,200` per spec:197.
    const abs = fmtUsd(Math.abs(n));
    return n < 0 ? `−${abs.startsWith('$') ? abs : abs}` : `+${abs}`;
  }
  if (kind === 'count') return fmtCount(n);
  if (kind === 'pct') return fmtPct(n);
  return fmtUsd(n);
}

export type CountUpProps = {
  value: number | null | undefined;
  formatKind?: CountUpFormatKind;
  duration?: number;
  className?: string;
  style?: CSSProperties;
};

export function CountUp({ value, formatKind = 'usd', duration = 950, className, style }: CountUpProps) {
  const [p, setP] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (value == null) {
      setP(1);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setP(1);
      return;
    }
    setP(0);
    const t0 = performance.now();
    const step = (t: number) => {
      const raw = Math.min(1, (t - t0) / duration);
      setP(1 - Math.pow(1 - raw, 3));
      if (raw < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [value, duration]);

  const display = value == null ? 0 : value * p;
  return (
    <span className={className} style={style}>
      {formatValue(display, formatKind)}
    </span>
  );
}

export default CountUp;
