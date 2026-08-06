-- money-backlog · M3 (2026-08-07) — feesBreakdown + threshold + USD frozen.
-- PLAN §3-M3 · additive-only, tất cả cột mới đều nullable.
-- Nguồn giá trị mô tả chi tiết trong sync-upsert.ts::classifyFee wiring.

-- AlterTable
ALTER TABLE "GoogleAdsAccount" ADD COLUMN     "feesBreakdownJson" JSONB,
ADD COLUMN     "thresholdAmount" DECIMAL(18,6),
ADD COLUMN     "thresholdAmountUsd" DECIMAL(18,6);
