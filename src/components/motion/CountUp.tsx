'use client';

// K-AOD-β · D398 · D148 THỪA KẾ · single rAF count-up implementation for the
// whole app. Consumers: /affiliate-offers/[id]?tab=cockpit hero + 5 KPI cards
// (β) and 4 /dashboard headline widgets (HeroBigW5 · HeroBigW6 · SubTileW2 ·
// SubTileW3 · β DI DỜI from those files' inline rAF loop). Second-copy law
// L-02 (feedback_second_copy_always_drifts) — grep guard in
// tests/kt-aod-beta-countup.test.mjs asserts requestAnimationFrame appears in
// exactly ONE src/** file after this ship.
//
// Contract:
//   value    — animation target. null/undefined ⇒ render format(0) statically
//              (no rAF, no work · matches D142 "empty ⇒ —" caller semantics
//              when caller feeds a null-passing formatter).
//   format   — number → string. Caller owns rounding/currency/sign. Called on
//              intermediate frames with `value * p` where p ∈ [0,1] eases from
//              0 → 1 over `duration` ms.
//   duration — ms. Default 950 (spec:180 baked animation duration match).
//   className / style — pass-through to the wrapper span so consumers can
//              carry font-size / weight / letter-spacing / color per spec.
//
// Motion:
//   easeOutCubic  1 - (1-t)^3
//   prefers-reduced-motion ⇒ set p=1 immediately (no rAF)
//   cancelAnimationFrame on unmount + on value/duration change (leak-safe)

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

export type CountUpProps = {
  value: number | null | undefined;
  format: (n: number) => ReactNode;
  duration?: number;
  className?: string;
  style?: CSSProperties;
};

export function CountUp({ value, format, duration = 950, className, style }: CountUpProps) {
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
      {format(display)}
    </span>
  );
}

export default CountUp;
