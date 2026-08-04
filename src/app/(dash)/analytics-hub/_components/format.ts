// Analytics Hub · Phase A · LOCAL display formatters.
// Scoped to /analytics-hub — enforces RULE-10 (no global money-format
// helper call anywhere in this route tree; grep gate blocks it in the
// pre-commit hook). Mirrors src/app/(dash)/dashboard/format.ts to avoid
// pulling the legacy money helper graph into the hub bundle.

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

export function fmtNative(value: number | null | undefined, currency: string): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const c = (currency || '').toUpperCase();
  const abs = Math.abs(value);
  const short = abs >= 10_000 ? `${nfCompact.format(abs / 1000)}K` : nfNoDecimal.format(abs);
  const symbol = c === 'USD' ? '$' : c === 'VND' ? '₫' : c === 'UAH' ? '₴' : c === 'EUR' ? '€' : c === 'GBP' ? '£' : '';
  return symbol ? `${symbol}${short}` : `${short} ${c}`;
}

export function fmtDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
