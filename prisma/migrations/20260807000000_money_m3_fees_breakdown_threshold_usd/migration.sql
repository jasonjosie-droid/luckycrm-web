-- money-backlog · M3-b (2026-08-07) — feesBreakdown lưu trữ + threshold USD frozen.
-- Additive-only. paymentThresholdAmount (native) đã có từ trước; M3-b chỉ thêm
-- bạn đồng hành USD frozen counterpart cùng cơ chế với feesTotalUsd/spendTotalUsd.

-- AlterTable
ALTER TABLE "GoogleAdsAccount" ADD COLUMN     "feesBreakdownJson" JSONB,
ADD COLUMN     "paymentThresholdAmountUsd" DECIMAL(18,6);
