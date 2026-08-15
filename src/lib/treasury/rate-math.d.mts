// K3a-v2 · V3 — typings cho rate.mjs (hàm thuần, luật §0.2 số 8d).
// Khuôn theo `src/lib/analytics/pick-prev.mjs`+`.d.mts` (K10 · project_kt_k10_cash_baseline_shipped).

export type RateInputRow = {
  monthKey: string;              // "YYYY-MM"
  ttVnd: number | null;          // Σ TT VNĐ của dòng = rate × source
  dest: number | null;           // lượng ĐÍCH (Quỹ Ads)
};

export declare function ratesByMonth(
  rows: ReadonlyArray<RateInputRow>,
): Map<string, number>;

export declare function pickRateWithFallback(
  ratesByMonthMap: Map<string, number>,
  targetMonth: string,
): number | null;

export declare function aggregateRateForMonth(
  rows: ReadonlyArray<RateInputRow>,
  targetMonth: string,
): number | null;

// K3a-v2-FIX-2 · V-F2-2: rate + sourceMonth (phân biệt own-month vs fallback).
export declare function pickRateWithSource(
  ratesByMonthMap: Map<string, number>,
  targetMonth: string,
): { rate: number | null; sourceMonth: string | null };
