-- K8a · CANON TIỀN v2 · LÕI (D31 · Jason chốt 14/08 · L19)
-- Thêm cột netCostUsd vào BillingSnapshot để period-diff accrual cùng hệ 2 vế.
-- Snapshot cũ giữ nguyên (netCostUsd NULL); period-diff coi NULL = "không có mốc",
-- KHÔNG fallback sang totalSpendAmountUsd (fallback = trộn hệ, tái phạm §N6).
-- D79: chưa golive, mất lịch sử OK — không backfill.
ALTER TABLE "BillingSnapshot" ADD COLUMN "netCostUsd" DECIMAL(18,6);
