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
  // D208 · HF-1 (23/08) · grain per-offer. Nhãn UI "Total Ads" (GLOSSARY §1 v2).
  netCostOfferUsd: number;
  totalPayUsd: number;
  // D218 · HF-BONUS-SURFACE (23/08) · netCost − Total Pay. Không trừ balance.
  // Có thể ÂM khi prepaid > tiêu (D217) — UI render '—' cho ca âm.
  totalBonusUsd: number;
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
// D210 · HF-1 (23/08): alias `totalAds` đã XOÁ (landmine 2-field signature drift
// — thân cần 4). Caller gọi thẳng `netCost(m)`.
export const totalPay: (m: Pick<MoneyInputs, 'paymentsTotalUsd'>) => number;
export const unpaid: (m: Pick<MoneyInputs, 'unpaidUsd'>) => number;
// D218 · HF-BONUS-SURFACE (23/08) · Total Bonus = netCost − Total Pay.
// 🟥 SIGNATURE `totalBonus(m: MoneyInputs)` — full shape (không Pick nhỏ hơn)
// vì thân gọi netCost(m) cần đủ 4 vế (spend + otherCost + adj + fees). Landmine
// cũ D210 (.d.mts hẹp hơn .mjs body → tsc xanh, runtime NaN) — signature này
// khớp thân đúng ngay từ đầu, D203 balanced-coverage.
export const bonusFromAmounts: (netCostUsd: number, totalPayUsd: number) => number;
export const totalBonus: (m: MoneyInputs) => number;
export const epc: (
  c: Pick<CommissionInputs, 'commAccrualUsd'>,
  o: Pick<OpsInputs, 'clicks'>,
) => number | null;
// D210 · HF-1 (23/08): signature nới lên full MoneyInputs vì thân gọi
// `netCost(m)` (đủ 4 vế: spend + other + adj + fees). Trước 23/08 signature
// chỉ 2 field vì thân gọi alias `totalAds(m)` cũng 2 field — cùng landmine
// tsc-xanh-runtime-NaN. Đóng cùng lúc với việc khai tử alias.
export const marginPerClickAccrual: (
  c: Pick<CommissionInputs, 'commAccrualUsd'>,
  m: MoneyInputs,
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
