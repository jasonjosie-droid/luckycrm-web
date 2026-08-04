// Analytics Hub · Phase B · Avg Commission per day (PURE).
// D20 · G10 formula. Verbatim from DATA_CONTRACT §5.1.
//
// avg = commissionUsd / GREATEST(1, (lastCaptureVn - firstCaptureVn + 1))
//
// Edge cases:
//   - 0 snapshots (firstCaptureVn or lastCaptureVn null) → avgUsdPerDay=null, daysInScope=0
//   - 1 snapshot only → daysInScope=1
//   - SciSpace example: 260 days, $2,600 comm → avg = $10.00/day

export type AvgCommScope =
  | { kind: 'refCode'; refCode: string }
  | { kind: 'domain'; domain: string };

export type AvgCommInput = {
  scope: AvgCommScope;
  /** Inclusive earliest BillingSnapshot.capturedAt (VN TZ), null if none. */
  firstCaptureVn: Date | null;
  /** Inclusive latest BillingSnapshot.capturedAt (VN TZ), null if none. */
  lastCaptureVn: Date | null;
  /** Sum of CommissionEntry.grossAmount where currency='USD' in the date range. */
  commissionUsd: number;
};

export type AvgCommResult = {
  avgUsdPerDay: number | null;   // null when no snapshots (UI renders "—")
  daysInScope: number;           // 0 when no snapshots
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Compute Avg Commission per day for a refCode or domain.
 * Verbatim §5.1 · timezone-neutral (caller already normalizes to VN calendar day).
 */
export function computeAvgCommissionPerDay(input: AvgCommInput): AvgCommResult {
  if (input.firstCaptureVn == null || input.lastCaptureVn == null) {
    return { avgUsdPerDay: null, daysInScope: 0 };
  }
  const t0 = input.firstCaptureVn.getTime();
  const t1 = input.lastCaptureVn.getTime();
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) {
    return { avgUsdPerDay: null, daysInScope: 0 };
  }
  // Inclusive span. Same-day = 1 day; GREATEST(1, days) protects against 0.
  const spanDays = Math.floor((t1 - t0) / MS_PER_DAY) + 1;
  const daysInScope = Math.max(1, spanDays);
  const avgUsdPerDay = input.commissionUsd / daysInScope;
  return { avgUsdPerDay, daysInScope };
}
