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
  /** Σ (netCostNative × convRateUsd) trong nhóm. null khi missingNet>0 hoặc chưa vế nào có số. */
  netCostUsd: number | null;
  /** Σ (paymentsNative × convRateUsd) trong nhóm. null khi missingPay>0 hoặc chưa vế nào có số. */
  totalPayUsd: number | null;
  /** Số CID duy nhất đóng góp vào nhóm. */
  cidCount: number;
  /** Số dòng sao kê `(cid, năm, tháng)` đã cộng. */
  periodCount: number;
  /** Số dòng bị bỏ vì `convRateUsd == null` — hỏng cả USD của hai vế. */
  missingRate: number;
  /** Số dòng có `netCostNative == null` (gồm cả dòng thiếu rate). */
  missingNet: number;
  /** Số dòng có `paymentsNative == null` (gồm cả dòng thiếu rate). */
  missingPay: number;
  /** Số dòng RỖNG CẢ HAI vế native — subset của (missingNet ∩ missingPay). */
  missingPeriods: number;
}

/**
 * Liệt kê tháng sao kê mà `range` phủ TRỌN. Kỳ cắt đôi bất kỳ tháng nào ⇒
 * `aligned=false`, `months=[]` (D244 · D232).
 *
 * `to` hợp lệ khi = ngày cuối tháng HOẶC = hôm nay VN (khớp G1 của
 * `granularityOf` — cho phép MTD/YTD/Q hiện tại kẹp today).
 *
 * `now` tham số BẮT BUỘC — caller truyền `nowForResolve` mà
 * `resolveTimeframe` đã có sẵn. Helper KHÔNG gọi `Date.now()` / `new Date()`.
 *
 * `month` trả về 1-12 (khớp `AccountStatementPeriod.month`).
 */
export function monthsFullyCovered(
  range: { from: Date; to: Date },
  now: Date,
): { months: Array<{ year: number; month: number }>; aligned: boolean };

/**
 * §HF-2 · D251 · D253 · một kỳ (cid, year, month) "đang chạy" ⇔ CẢ HAI đúng:
 *   (a) tháng đó CHƯA kết thúc (lịch VN)
 *   (b) `account.closedAt == null`
 *
 * `now` tiêm vào (thuần, không `Date.now()`).
 */
export function isAccountRunningMonth(
  account: { closedAt: Date | null },
  candidateMonth: { year: number; month: number },
  now: Date,
): boolean;

/**
 * Gom sao kê theo `key` caller cung cấp và quy về USD tại rate đóng băng
 * của từng dòng. Thiếu rate hoặc thiếu MỘT vế ⇒ tổng của VẾ đó null,
 * đếm được (D142 · D203).
 */
export function sumStatementsByKey(
  rows: readonly StatementRow[],
): Map<string, StatementAggregate>;
