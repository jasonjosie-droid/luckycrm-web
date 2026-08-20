// K9b · V3 · Type sidecar for `compute-fx-diff.mjs` (luật 8d + 8e).

export type FxDiffTransferInput = {
  fromCurrency: string;
  toCurrency: string;
  amountOut: number;
  amountIn: number;
  rate: number | null;
};

export type FxDiffPerHop = {
  fromCurrency: string;
  toCurrency: string;
  contribVnd: number | null;
  reason: string;
};

export type FxDiffResult = {
  gFxDiffVnd: number | null;
  gCanCompute: boolean;
  perHop: FxDiffPerHop[];
  missingRateCurrencies: string[];
};

export function computeFxDiff(input: {
  transfers: ReadonlyArray<FxDiffTransferInput>;
  rateNowPerUnit: (currencyCode: string) => number | null;
}): FxDiffResult;
