// Analytics Hub · Phase A · Avg Commission per day (SKELETON).
// D20 · G10 formula. Phase A ships types + JSDoc only; Phase B lands
// the SQL query per DATA_CONTRACT §5 + pure JS mirror for tests.
//
// Formula (verbatim DATA_CONTRACT §5.1):
//   date_bounds = [MIN, MAX] of BillingSnapshot.capturedAt AT TIME ZONE VN
//     for CIDs linked to scope (refCode or domain)
//   comm_total = SUM(CommissionEntry.grossAmount) where scope + USD
//   avg = comm_total / GREATEST(1, (end_date - start_date + 1))
//
// Edge cases (test mirror `analytics-avg-comm-per-day.test.mjs`):
//   - 0 snapshots → return null → UI "—"
//   - 1 snapshot only → denominator = 1 day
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

/**
 * Compute Avg Commission per day for a refCode or domain.
 *
 * Phase A: throws. Phase B: pure implementation verbatim §5.1.
 */
export function computeAvgCommissionPerDay(_input: AvgCommInput): AvgCommResult {
  throw new Error('avg-commission-per-day: not implemented — Phase B (G10 · DATA_CONTRACT §5.1)');
}
