// K9a · Type sidecar for `custody-reconciliation.mjs` (luật 8d + 8e).
// TS caller import từ đây; runtime import từ `.mjs`.

export type ReconciliationInput = {
  outflowVnd: number | null;
  aUsdtWalletVnd: number | null;
  bAgencyVnd: number | null;
  cVccProviderVnd: number | null;
  dGadsBalanceVnd: number | null;
  eTotalPayVnd: number | null;
  fFeeVnd: number | null;
  gFxDiffVnd: number | null;
};

export type ReconciliationResult = {
  outflowVnd: number | null;
  a: number | null;
  b: number | null;
  c: number | null;
  d: number | null;
  e: number | null;
  f: number | null;
  g: number | null;
  h: number | null;
  hSwallowsG: boolean;
  missing: string[];
};

export function computeReconciliation(input: ReconciliationInput): ReconciliationResult;

export type CustodySnapshotInput = {
  custodyKind: string;
  amount: number;
  currencyCode: string;
};

export type CustodyByKindResult = {
  byKind: Record<string, { vnd: number | null; missingCount: number; count: number }>;
  totalByKindVnd: Record<string, number | null>;
};

export function sumCustodyByKind(
  snapshots: ReadonlyArray<CustodySnapshotInput>,
  quoteToVnd: (amount: number, currencyCode: string) => number | null,
): CustodyByKindResult;

export type TopupFeeInput = {
  amount: number | string;
  amountSource: number | string | null;
  rateVndPerUnit: number | string | null;
};

export function sumFeeVnd(topups: ReadonlyArray<TopupFeeInput>): {
  feeVnd: number;
  skippedCount: number;
  countedCount: number;
};

export type CustodyPickInput = {
  custodyKind: string;
  custodyName: string;
  currencyId: number;
  currencyCode: string;
  amount: number | string;
  periodKey: string;
};

export type CustodyPickResult = {
  custodyKind: string;
  custodyName: string;
  currencyCode: string;
  amount: number;
  periodKey: string;
};

export function pickLatestPerCustody(
  snapshots: ReadonlyArray<CustodyPickInput>,
  maxPeriodKey: string,
): CustodyPickResult[];
