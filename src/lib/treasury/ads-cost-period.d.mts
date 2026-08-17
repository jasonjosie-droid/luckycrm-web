// K5b · V1 — typings cho ads-cost-period.mjs (hàm thuần, luật §0.2 số 8d).
// Khuôn theo `rate-math.d.mts` (K3a-v2 V-HF-1).

export type CidMonthRow = {
  accountId: number;
  accountType: string | null;   // null = chưa gán ⇒ loại khỏi tổng VNĐ (D127b)
  monthKey: string;             // "YYYY-MM"
  paymentsUsd: number;          // Total Pay per CID trong THÁNG đó (settled)
};

export type PeriodMonthBucket = {
  paymentsUsd: number;
  vnd: number;
  unclassified: number;
  missingRate: number;
  covered: number;
};

export type PeriodAccountTypeBucket = {
  paymentsUsd: number;
  vnd: number;
};

export type EnrichedRow = {
  accountId: number;
  accountType: string | null;
  monthKey: string;
  paymentsUsd: number;
  rate: number | null;
  vnd: number | null;
  status: 'ok' | 'unclassified' | 'missing-rate';
};

export type AdsCostPeriodResult = {
  totalVnd: number;
  totalPaymentsUsd: number;
  byMonth: Record<string, PeriodMonthBucket>;
  byAccountType: Record<string, PeriodAccountTypeBucket>;
  unclassifiedRowCount: number;
  missingRateRowCount: number;
  coveredRowCount: number;
  unclassifiedAccountIds: number[];
  rowsEnriched: EnrichedRow[];
};

export declare function sumAdsCostForPeriod(
  rows: ReadonlyArray<CidMonthRow>,
  months: ReadonlyArray<string>,
  rateGetter: (monthKey: string, accountType: string) => number | null,
): AdsCostPeriodResult;

export declare function monthsInRangeInclusive(
  fromISO: string,
  toISO: string,
): string[];

// K5b · FIX-1 · Tiền trả TRONG một tháng per CID = hiệu hai mốc luỹ kế
// (`paymentsTotalUsd` là LUỸ KẾ TRỌN ĐỜI, không phải số của tháng).
// Khuôn `pickPrevPaymentsBaseline` · `sumPeriodDiff`. Clamp âm về 0.
export declare function paymentsUsdInMonth(
  snapshots: ReadonlyArray<{ capturedAt: Date; paymentsTotalUsd: number | null }>,
  monthKey: string,
): number;
