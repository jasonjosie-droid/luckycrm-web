-- K10 · MỐC KỲ CHO TIỀN ĐÃ TRẢ (D31 · D83 · Jason chốt 15/08 · L22)
-- Thêm cột paymentsTotalUsd vào BillingSnapshot để period-diff CASH cùng hệ 2 vế
-- (curr.paymentsTotalUsd − prev_bs.paymentsTotalUsd). Bịt khe hở schema 2026-08-05
-- khiến pickPrevBaseline phải mượn totalSpendAmountUsd cho vế cash (§N6 luật ghép hệ).
-- Snapshot cũ giữ nguyên (paymentsTotalUsd NULL); pickPrevPaymentsBaseline trả null
-- ⇒ base=0. 🟥 KHÔNG fallback sang totalSpendAmountUsd (đối xứng K8a).
-- D79: chưa golive, mất lịch sử OK — không backfill.
ALTER TABLE "BillingSnapshot" ADD COLUMN "paymentsTotalUsd" DECIMAL(18,6);
