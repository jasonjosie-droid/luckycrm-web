import type { Decimal } from '@prisma/client/runtime/library';

// Numeric accepts Prisma Decimal (runtime = number after db.ts extension, but Prisma types stay Decimal).
export type Numeric = number | Decimal | null | undefined;

function toNum(v: Numeric): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  // Decimal or Decimal-like with toNumber
  const n = typeof (v as { toNumber?: () => number }).toNumber === 'function'
    ? (v as { toNumber: () => number }).toNumber()
    : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function fmtMoney(amount: Numeric, currency?: string | null) {
  const n = toNum(amount);
  if (n == null) return '—';
  const s = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
  return currency ? `${s} ${currency}` : s;
}

export function fmtNumber(v: Numeric) {
  const n = toNum(v);
  if (n == null) return '—';
  return new Intl.NumberFormat('en-US').format(n);
}

export function fmtPct(v: Numeric) {
  const n = toNum(v);
  if (n == null) return '—';
  return n.toFixed(2) + '%';
}

export function fmtDate(iso: string | Date | null | undefined) {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
}

export function fmtDateTime(iso: string | Date | null | undefined) {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN');
}

// DD-MM-YYYY dash separator, no time. Compact form for date cells; keeps mono
// alignment stable while dropping the noisy HH:MM:SS.
export function fmtDateDDMMYYYY(iso: string | Date | null | undefined): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

export function relTime(iso: string | Date | null | undefined) {
  if (!iso) return 'Chưa từng';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const ms = Date.now() - d.getTime();
  if (Number.isNaN(ms)) return 'Chưa từng';
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s trước`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}p trước`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h trước`;
  return d.toLocaleDateString('vi-VN');
}

// Helper for arithmetic on Prisma Decimal fields.
// Usage: `const total = num(a.cost) + num(b.cost);`
export function num(v: Numeric): number {
  return toNum(v) ?? 0;
}
