// Dashboard V1 · display formatters (Phase C).
// Kept LOCAL to this route to satisfy RULE-10 · MoneyStat wrapper policy —
// no global money-format helper calls here. Grep gate enforced by
// scripts/hooks/pre-commit Rule C = 0 hits in src/app/(dash)/dashboard/.

const nfNoDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nfCompact = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const nfPct2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function fmtUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  return `${sign}$${nfNoDecimal.format(Math.abs(value))}`;
}

export function fmtUsdCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${nfCompact.format(abs / 1_000_000)}M`;
  if (abs >= 10_000) return `${sign}$${nfCompact.format(abs / 1_000)}k`;
  return `${sign}$${nfNoDecimal.format(abs)}`;
}

export function fmtPctSigned(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '—';
  const arrow = pct >= 0 ? '↑' : '↓';
  return `${arrow} ${nfPct2.format(Math.abs(pct))}%`;
}

export function fmtDeltaUsd(delta: number | null | undefined): string {
  if (delta == null || !Number.isFinite(delta)) return '—';
  const arrow = delta >= 0 ? '↑' : '↓';
  const sign = delta >= 0 ? '+' : '-';
  return `${arrow} ${sign}$${nfNoDecimal.format(Math.abs(delta))}`;
}

// Render native balance with currency-appropriate symbol.
// Used by W12 CID Risk when CurrencyMode = 'native' (mixed VND/USD/UAH).
export function fmtNative(value: number | null | undefined, currency: string): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const c = (currency || '').toUpperCase();
  const abs = Math.abs(value);
  // Compact for large native numbers (VND 120000 → ₫120K)
  const short = abs >= 10_000 ? `${nfCompact.format(abs / 1000)}K` : nfNoDecimal.format(abs);
  const symbol = c === 'USD' ? '$' : c === 'VND' ? '₫' : c === 'UAH' ? '₴' : c === 'EUR' ? '€' : c === 'GBP' ? '£' : '';
  return symbol ? `${symbol}${short}` : `${short} ${c}`;
}

// Simple relative time — mirror of lib/format:relTime scoped local to
// avoid a legacy-format import (which pulls fmtMoney into the graph).
export function fmtRel(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const ms = Date.now() - d.getTime();
  if (Number.isNaN(ms)) return '—';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s trước`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}p trước`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h trước`;
  const day = Math.floor(hr / 24);
  return `${day}d trước`;
}

// Month "YYYY-MM" → "MM/YY" for bar chart labels.
export function fmtMonthShort(ym: string): string {
  const [y, m] = ym.split('-');
  if (!y || !m) return ym;
  return `${m}/${y.slice(2)}`;
}

// K-UI-BUGFIX (Wave 6 · X-12): app-wide date-only render "d/m/yyyy".
// Accepts an ISO-8601 date string (yyyy-mm-dd... or full ISO with time) or a Date.
// Returns "—" for empty/invalid input. Never prints raw ISO to the UI.
export function fmtDate(iso: string | Date | null | undefined): string {
  if (iso == null || iso === '') return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '—';
  const day = d.getDate();
  const month = d.getMonth() + 1;
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}
