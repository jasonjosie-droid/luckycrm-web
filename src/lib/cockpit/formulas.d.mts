// TS type sidecar cho formulas.mjs. Canonical logic ở .mjs (lý do: tests
// Node ESM không bundle TS — xem header formulas.mjs).

/** Các thành phần tài chính đã cộng lại ở tầng project/ref (USD frozen). */
export type MoneyInputs = {
  spendTotalUsd: number;
  otherCostUsd: number;
  adjustmentTotalUsd: number;
  feesTotalUsd: number;
  paymentsTotalUsd: number;
  unpaidUsd: number;
};

/** Chỉ số hoạt động — click/impression (KHÔNG suy diễn được doanh thu). */
export type OpsInputs = {
  clicks: number;
  impressions: number;
};

/** Hoa hồng đã cộng lại — 2 cột N4/CANON §4 · cash vs accrual. */
export type CommissionInputs = {
  commAccrualUsd: number;
  commCashUsd: number;
};

/** Chi phí phụ trợ tách khỏi netCost — CANON §4 cột "P&L". */
export type ExpenseInputs = {
  gatewayFeeUsd: number;
  opCostUsd: number;
};

export type CockpitDerivedMetrics = {
  netCostUsd: number;
  totalAdsUsd: number;
  totalPayUsd: number;
  unpaidUsd: number;
  epcUsd: number | null;
  marginPerClickAccrualUsd: number | null;
  marginPerClickCashUsd: number | null;
  roiAccrual: number | null;
  roiCash: number | null;
  accrualPLUsd: number;
  cashPLUsd: number;
};

export const netCost: (m: MoneyInputs) => number;
export const totalAds: (m: Pick<MoneyInputs, 'spendTotalUsd' | 'otherCostUsd'>) => number;
export const totalPay: (m: Pick<MoneyInputs, 'paymentsTotalUsd'>) => number;
export const unpaid: (m: Pick<MoneyInputs, 'unpaidUsd'>) => number;
export const epc: (
  c: Pick<CommissionInputs, 'commAccrualUsd'>,
  o: Pick<OpsInputs, 'clicks'>,
) => number | null;
export const marginPerClickAccrual: (
  c: Pick<CommissionInputs, 'commAccrualUsd'>,
  m: Pick<MoneyInputs, 'spendTotalUsd' | 'otherCostUsd'>,
  o: Pick<OpsInputs, 'clicks'>,
) => number | null;
export const marginPerClickCash: (
  c: Pick<CommissionInputs, 'commCashUsd'>,
  m: Pick<MoneyInputs, 'paymentsTotalUsd'>,
  o: Pick<OpsInputs, 'clicks'>,
) => number | null;
export const roiAccrual: (
  c: Pick<CommissionInputs, 'commAccrualUsd'>,
  m: MoneyInputs,
) => number | null;
export const roiCash: (
  c: Pick<CommissionInputs, 'commCashUsd'>,
  m: Pick<MoneyInputs, 'paymentsTotalUsd'>,
) => number | null;
export const accrualPL: (c: CommissionInputs, m: MoneyInputs, e: ExpenseInputs) => number;
export const cashPL: (c: CommissionInputs, m: MoneyInputs, e: ExpenseInputs) => number;
export const deriveMetrics: (
  money: MoneyInputs,
  comm: CommissionInputs,
  ops: OpsInputs,
  exp: ExpenseInputs,
) => CockpitDerivedMetrics;
