// §HF-3 · HF-ACCOUNT-SET-PARITY (28/08) — sidecar kiểu cho aggregate-accounts.mjs.
//
// Sidecar `.d.mts` cho `.mjs` canonical logic. Cùng khuôn `formulas.d.mts` +
// `budget-terms.d.mts` (ARCH §5 · MASTER phán P1-(c)-REV).
//
// Input type TỐI THIỂU cấu trúc — đúng các field hàm ĐỌC (4 cột thành phần +
// paymentsTotalUsd + balanceAmountUsd + netCostUsd + clicks/impressions).
// `AccountRow` trong `fetch-data.ts` (Prisma select shape) assignable về nó
// — hai type tả hai vật khác nhau (select shape ⊃ sàn input), không phải
// bản chép (không vi phạm RULE-3).

import type { CockpitMoneyRow } from './types';

/** Sàn input của aggregateAccounts — đúng field hàm đọc. */
export type AggregateInputAccount = {
  spendTotalUsd: unknown;
  otherCostUsd: unknown;
  adjustmentTotalUsd: unknown;
  feesTotalUsd: unknown;
  paymentsTotalUsd: unknown;
  balanceAmountUsd: unknown;
  /**
   * §HF-3 · Cột lưu LPP ghi thẳng từ Billing Details Google (D31/K8a).
   * Nguồn Total Ads canon v2 (GLOSSARY §1) — payload cockpit đọc field này.
   */
  netCostUsd: unknown;
  campaignsClicks: number | null;
  campaignsImpressions: number | null;
};

/** Output = shape mà `CockpitMoneyRow` mô tả (giữ cho caller không đổi). */
export type AggregateMoneyRow = CockpitMoneyRow;

export const aggregateAccounts: (
  accs: AggregateInputAccount[],
  comm: { commAccrualUsd: number; commCashUsd: number },
  gates: { totalBonusVisible: boolean },
) => AggregateMoneyRow;
