'use client';

// AU3 (2026-08-02) · MoneyStat — client-side Stat card that respects currency mode.
// Wraps the server-render Stat pattern with useCurrencyMode swap logic.
// Use this instead of plain <Stat value={fmtMoney(...)} /> for money values that
// have a USD counterpart, so the toggle in AppBar affects the display.

import { fmtMoney } from '@/lib/format';
import { useCurrencyMode } from '@/lib/currency-mode';

function toNum(v: unknown): number | null {
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function MoneyStat({
  label,
  native,
  usd,
  nativeCurrency,
  sub,
  accent,
}: {
  label: string;
  native: unknown;         // native amount (typed column, Prisma Decimal or number)
  usd?: unknown;           // USD-frozen sibling (may be null if Wise fail or no counterpart)
  nativeCurrency: string | null;
  sub?: string;
  accent?: 'green' | 'red';
}) {
  const { mode } = useCurrencyMode();
  const n = toNum(native);
  const u = toNum(usd);

  const usingUsd = mode === 'usd' && u != null;
  const usdFallback = mode === 'usd' && u == null && n != null; // Wise fail
  const displayValue = usingUsd ? u : n;
  const displayCurrency = usingUsd ? 'USD' : nativeCurrency;

  const color = accent === 'green' ? 'var(--data-pos)' : accent === 'red' ? 'var(--data-neg)' : undefined;
  return (
    <div className="card px-4 py-3">
      <div className="muted text-xs uppercase tracking-wide">
        {label}
        {usingUsd && <span className="ml-1 text-[9px]" style={{ opacity: 0.6 }}>· USD</span>}
        {usdFallback && <span className="ml-1 text-[9px]" title="USD unavailable (Wise fail) — showing native" style={{ color: 'var(--data-neg)', opacity: 0.7 }}>· USD n/a</span>}
      </div>
      <div className="text-base font-semibold mt-1 font-mono" style={{ color, opacity: usdFallback ? 0.7 : 1 }}>
        {fmtMoney(displayValue, displayCurrency)}
      </div>
      {sub && <div className="muted text-xs mt-0.5">{sub}</div>}
    </div>
  );
}
