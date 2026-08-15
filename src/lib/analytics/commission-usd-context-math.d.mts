// K3b · V5 · typings cho commission-usd-context.mjs (hàm thuần, luật §0.2 số 8d).
// Khuôn theo `src/lib/treasury/rate-math.d.mts` (K3a) + `src/lib/analytics/pick-prev.d.mts` (K10).

export type RowUsdReason =
  | 'usd-native'
  | 'sold-own-month'
  | 'sold-fallback'
  | 'unsold-non-usd'
  | 'no-rate';

export type CommissionUsdCtx = {
  saleRateMap: Map<string, number>;
  usdCurrencyId: number | null;
};

export type UsdSaleRow = {
  soldAt: Date | string | null;
  grossAmount: number;
  saleRateVnd: number | null;
};

export type CommissionRowForUsd = {
  currencyId: number | null;
  grossAmount: number;
  saleRateVnd: number | null;
  soldAt: Date | string | null;
};

export type RowUsdResult = {
  usd: number | null;
  reason: RowUsdReason;
  fallbackMonth?: string;
};

export declare function monthKeyOfSold(
  soldAt: Date | string | null | undefined,
): string | null;

export declare function buildSaleRateMap(
  usdSaleRows: ReadonlyArray<UsdSaleRow>,
): Map<string, number>;

export declare function pickSaleRateWithSource(
  saleRateMap: Map<string, number>,
  targetMonth: string,
): { rate: number; from: string; isFallback: boolean } | null;

export declare function rowUsd(
  row: CommissionRowForUsd,
  ctx: CommissionUsdCtx,
): RowUsdResult;
