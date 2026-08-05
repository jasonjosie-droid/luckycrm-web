// L-4 accrual (2026-08-05, N2) · Canonical earnedMonth resolver.
//
// A commission row's accounting bucket is `earnedMonth` (YYYY-MM), NOT `entryDate`.
// Rows imported before Phase A migration have `earnedMonth = NULL`; for those we
// fall back to `monthOf(entryDate) - 1` per L4-accrual.md §2 (net-30 assumption).
// Backfill script sets earnedMonth explicitly so this fallback stops firing once
// scripts/backfill-commission-earned-month.mjs has run against the DB.
//
// N4 · Two revenue columns:
//   Lãi (đã nhận)   = sum(grossAmount) where status = 'RECEIVED'
//   Lãi (gồm dự kiến) = sum(grossAmount) where status IN ('PENDING','APPROVED','RECEIVED')
// (DECLINED excluded from both — never counted.)

export type EarnedMonthRow = { earnedMonth?: string | null; entryDate: string };
export type CommissionStatusRow = { status?: string | null };

// Given "YYYY-MM-DD", return the previous calendar month as "YYYY-MM".
// Wraps year rollover: 2026-01-15 → "2025-12".
export function priorMonthOf(ymd: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(ymd);
  if (!m) return ymd.slice(0, 7);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || mo < 1 || mo > 12) return ymd.slice(0, 7);
  const py = mo === 1 ? y - 1 : y;
  const pm = mo === 1 ? 12 : mo - 1;
  return `${py}-${String(pm).padStart(2, '0')}`;
}

// Return canonical earned-month bucket "YYYY-MM" for a commission row.
// Uses row.earnedMonth if set (typed axis), else falls back to prior-month of entryDate.
export function earnedMonthOf(row: EarnedMonthRow): string {
  if (row.earnedMonth && /^\d{4}-\d{2}$/.test(row.earnedMonth)) return row.earnedMonth;
  return priorMonthOf(row.entryDate);
}

// N4 · Status classification for the two revenue columns.
// Unknown status defaults to RECEIVED (matches schema default). DECLINED excluded.
const STATUS_RECEIVED = new Set(['RECEIVED']);
const STATUS_INCLUDES_PENDING = new Set(['RECEIVED', 'PENDING', 'APPROVED']);
const STATUS_DECLINED = new Set(['DECLINED']);

export function isReceivedStatus(row: CommissionStatusRow): boolean {
  const s = (row.status || 'RECEIVED').toUpperCase();
  return STATUS_RECEIVED.has(s);
}

export function isPendingLikeStatus(row: CommissionStatusRow): boolean {
  const s = (row.status || 'RECEIVED').toUpperCase();
  return STATUS_INCLUDES_PENDING.has(s);
}

export function isDeclinedStatus(row: CommissionStatusRow): boolean {
  const s = (row.status || '').toUpperCase();
  return STATUS_DECLINED.has(s);
}

// Widen an entryDate WHERE range so that earnedMonth-in-range queries also
// capture rows whose earnedMonth is derived by fallback (i.e. entryDate ≈ +1 month).
// Adds ~45 days on both ends for safety; caller MUST post-filter by earnedMonthOf().
export function widenEntryDateRange(fromYmd: string, toYmd: string): { from: string; to: string } {
  const from = new Date(fromYmd + 'T00:00:00Z');
  const to = new Date(toYmd + 'T23:59:59Z');
  // Earned "2026-07" via fallback = entryDate roughly in 2026-08 (net-30).
  // Widen +45d each side to be safe for early/late net terms.
  from.setUTCDate(from.getUTCDate() - 45);
  to.setUTCDate(to.getUTCDate() + 45);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

// Filter a fetched batch to rows whose earnedMonthOf() falls within [fromYm, toYm]
// inclusive. Complements widenEntryDateRange() — DB filter is loose, JS filter is tight.
export function filterByEarnedMonth<T extends EarnedMonthRow>(
  rows: T[],
  fromYm: string,
  toYm: string,
): T[] {
  return rows.filter((r) => {
    const em = earnedMonthOf(r);
    return em >= fromYm && em <= toYm;
  });
}
