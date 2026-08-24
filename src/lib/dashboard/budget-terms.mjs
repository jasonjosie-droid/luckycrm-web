// V5 (HF-1 · D209) · Budget terms từ netCost.
//
// Nguồn: tách khỏi compute-metrics.ts::computeBudgetTerms (đã xoá).
// Sidecar .mjs + .d.mts để test hành vi import THẲNG từ source thật
// (feedback_test_guard_reads_source · CẤM mirror inline).
//
// D209: MỘT hàm thuần cho MỘT semantic input (netCost per-workspace).
// Không dựng computeBudgetFromAdsCost — β đã khai tử (D207), dead code
// mời gọi caller mới truyền sai cặp.

/**
 * Prisma Decimal → number defensive coerce.
 * @param {unknown} v
 * @returns {number}
 */
export function num(v) {
  if (v == null) return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function safeDiv(numer, denom) {
  if (!denom || !Number.isFinite(denom)) return 0;
  const r = numer / denom;
  return Number.isFinite(r) ? r : 0;
}

/**
 * Compute unpaid breakdown từ netCost per-workspace.
 *
 * D209 · MỘT semantic input: netCost đã đầy đủ (spend + otherCost + adj + fees)
 * ở grain per-workspace (D208 · netCostWorkspaceUsd). Caller KHÔNG truyền
 * spend/tax/fee/adj rời — nếu cần semantic khác thì DỰNG hàm mới KHI có
 * caller thật (CẤM dead code).
 *
 * CANON §4 · công thức:
 *   unpaid    = max(0, netCost − totalPay)  (trick ngưỡng — đã tiêu, chưa charge)
 *   unpaidPct = 100 × unpaid / (unpaid + totalPay)   (CANON §5 luật ghép hệ · cùng hệ tử)
 *
 * REVIEW FIX-3 (2026-08-06) · unpaidUsdOverride: authoritative số per-row từ
 * balanceAmountUsd (CANON §4b). Khi truyền, thay thế fallback
 * `max(0, netCost − totalPay)` dùng bởi unit test / legacy caller.
 * Mẫu số unpaidRatioPct giữ nguyên nghĩa (unpaid + totalPay).
 *
 * D215 · HF-BONUS-SURFACE · hai alias chết `optimizedBudgetUsd` +
 * `budgetEfficiencyPct` đã XOÁ. Chúng chỉ tồn tại để nuôi W9 BudgetRing —
 * consumer đã xoá cùng ngày (D215 GUARD: field mồ côi = BLOCK). Bonus dashboard
 * KHÔNG suy từ unpaid nữa — nhãn "Total Bonus" chuyển sang bind `totalBonusUsd`
 * (netCost − Total Pay · D218) ở surface riêng.
 *
 * @param {{ netCostWorkspaceUsd: number, totalPayUsd: number, unpaidUsdOverride?: number }} input
 * @returns {{ totalPayUsd: number, taxFeeUsd: number, adjustmentUsd: number, netCostUsd: number, unpaidUsd: number, unpaidRatioPct: number }}
 */
export function computeBudgetFromNetCost(input) {
  const netCostUsd = num(input.netCostWorkspaceUsd);
  const totalPayUsd = num(input.totalPayUsd);
  // D209 · caller pass netCost đầy đủ ⇒ tax/fee/adj đã gồm bên trong.
  // Output shape giữ nguyên (compat MoneyBlock) nhưng bằng 0 vì hàm không
  // có thông tin phân rã — consumer render `money.taxFeeUsd` sẽ hiện 0.
  const taxFeeUsd = 0;
  const adjustmentUsd = 0;
  // REVIEW FIX-3 · prefer per-row unpaid (CANON §4b). Fallback to netCost−pay.
  const unpaidUsd = input.unpaidUsdOverride != null
    ? Math.max(0, num(input.unpaidUsdOverride))
    : Math.max(0, netCostUsd - totalPayUsd);
  // REVIEW FIX-6 · CANON §5 luật ghép hệ: mẫu số cùng hệ với tử.
  const unpaidRatioPct = 100 * safeDiv(unpaidUsd, unpaidUsd + totalPayUsd);
  return {
    totalPayUsd, taxFeeUsd, adjustmentUsd,
    netCostUsd, unpaidUsd, unpaidRatioPct,
  };
}
