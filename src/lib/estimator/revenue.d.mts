// Type sidecar for revenue.mjs (BẪY 8e: no revenue.ts sibling).
export interface RevenueInputs {
  winners: number;
  profitOrder: number;
  ordersDay: number;
  winPct: number;
  testBudget: number;
}
export interface RevenueByScaleRow {
  winners: number;
  perMonth: number;
  perYear: number;
  mustTest: number;
  testBurn: number;
  netYear1: number;
}
export interface RevenueResult {
  perDay: number;
  perMonth: number;
  perYear: number;
  mustTest: number;
  losers: number;
  testBurn: number;
  netYear1: number;
  /** ngày hoàn vốn; Infinity when perDay ≤ 0 (call-site renders '—'). */
  payback: number;
  byScale: RevenueByScaleRow[];
}
export declare function computeRevenue(inputs: RevenueInputs): RevenueResult;
export declare const BY_SCALE_WINNERS: readonly number[];
