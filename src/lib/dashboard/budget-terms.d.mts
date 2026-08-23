// V5 (HF-1 · D209) · TypeScript types cho budget-terms.mjs sidecar.
//
// Landmine 8e: file .d.mts + .mjs cùng tên gốc `budget-terms` — trong cùng
// thư mục KHÔNG được có `budget-terms.ts` (tsc chọn .ts, bundler có thể
// chọn .mjs). Đo trước khi thêm: `ls src/lib/dashboard/budget-terms.*` chỉ
// có `.mjs` và `.d.mts`.

export type BudgetFromNetCostInput = {
  /** netCost đủ 4 vế (spend + otherCost + adj + fees) · luỹ kế · per-workspace (D208). */
  netCostWorkspaceUsd: number;
  /** paymentsTotalUsd settled · nguồn ĐỘC LẬP với netCost (CANON §4). */
  totalPayUsd: number;
  /** CANON §4b · Σ max(0, balanceAmountUsd) per-row (REVIEW FIX-3). */
  unpaidUsdOverride?: number;
};

export type BudgetTermsOutput = {
  totalPayUsd: number;
  /** D209 · always 0 (deprecated shape · caller pass netCost đã gồm). */
  taxFeeUsd: number;
  /** D209 · always 0 (deprecated shape · same reason). */
  adjustmentUsd: number;
  /** CANON §2 · = netCostWorkspaceUsd input. Nghĩa vụ phải trả kỳ này. */
  netCostUsd: number;
  /** CANON §4 · "Total Bonus" · trick ngưỡng. */
  unpaidUsd: number;
  /** CANON §5 · 100 × unpaid / (unpaid + totalPay). */
  unpaidRatioPct: number;
  /** @deprecated CANON §4/§7 B6 · mirror unpaidUsd (positive). */
  optimizedBudgetUsd: number;
  /** @deprecated CANON §4 · mirror unpaidRatioPct. */
  budgetEfficiencyPct: number;
};

export function num(v: unknown): number;
export function computeBudgetFromNetCost(input: BudgetFromNetCostInput): BudgetTermsOutput;
