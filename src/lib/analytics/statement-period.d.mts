// TS type sidecar cho statement-period.mjs. Canonical logic ở .mjs (tests
// Node ESM không bundle TS — xem header statement-period.mjs). `.d.mts` cho
// phép TS import dù `tsconfig.json` để `allowJs: false` (khuôn giống
// pick-prev.d.mts, dedupe.d.mts, formulas.d.mts).

export interface StatementRow {
  /** Khoá gom do caller cung cấp — D228: byDomain (không ws) vs byRef (có ws). */
  key: string;
  /** `computeNetCostNative(kỳ)` của dòng sao kê (native tệ CID). null = 4 vế đều rỗng. */
  netCostNative: number | null;
  /** `AccountStatementPeriod.paymentsTotal` — D221: đã abs, đã trừ refund. */
  paymentsNative: number | null;
  /** Rate USD đóng băng tại thời điểm ghi kỳ. null = dòng không quy được. */
  convRateUsd: number | null;
  /** CID cho phép đếm `cidCount` duy nhất trong tổng. */
  cid: string;
}

export interface StatementAggregate {
  /** Σ (netCostNative × convRateUsd) trong nhóm. null khi có bất kỳ missing*. */
  netCostUsd: number | null;
  /** Σ (paymentsNative × convRateUsd) trong nhóm. null khi có bất kỳ missing*. */
  totalPayUsd: number | null;
  /** Số CID duy nhất đóng góp vào nhóm. */
  cidCount: number;
  /** Số dòng sao kê `(cid, năm, tháng)` đã cộng. */
  periodCount: number;
  /** Số dòng bị bỏ vì `convRateUsd == null`. */
  missingRate: number;
  /** Số dòng bị bỏ vì rỗng cả `netCostNative` lẫn `paymentsNative`. */
  missingPeriods: number;
}

/**
 * Liệt kê tháng sao kê mà `range` phủ TRỌN. Kỳ cắt đôi bất kỳ tháng nào ⇒
 * `aligned=false`, `months=[]` (D244 · D232).
 *
 * `month` trả về 1-12 (khớp `AccountStatementPeriod.month`).
 */
export function monthsFullyCovered(range: {
  from: Date;
  to: Date;
}): { months: Array<{ year: number; month: number }>; aligned: boolean };

/**
 * Gom sao kê theo `key` caller cung cấp và quy về USD tại rate đóng băng
 * của từng dòng. Thiếu rate hoặc thiếu dòng ⇒ tổng NULL, đếm được (D142).
 */
export function sumStatementsByKey(
  rows: readonly StatementRow[],
): Map<string, StatementAggregate>;
