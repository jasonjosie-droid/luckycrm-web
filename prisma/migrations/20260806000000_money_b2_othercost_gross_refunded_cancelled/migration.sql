-- money/B2 (2026-08-06 · CANON §2c/§4c · B15/B13/B12).
-- Additive · TẤT CẢ nullable, 0 DEFAULT, 0 NOT NULL, 0 DROP.
-- Ext bản CŨ không gửi các field mới → server coi null, không side-effect.

-- AlterTable
ALTER TABLE "GoogleAdsAccount" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "otherCost" DECIMAL(18,6),
ADD COLUMN     "otherCostUsd" DECIMAL(18,6),
ADD COLUMN     "paymentsGross" DECIMAL(18,6),
ADD COLUMN     "paymentsGrossUsd" DECIMAL(18,6),
ADD COLUMN     "paymentsRefunded" DECIMAL(18,6),
ADD COLUMN     "paymentsRefundedUsd" DECIMAL(18,6);

-- AlterTable
ALTER TABLE "AccountStatementPeriod" ADD COLUMN     "otherCost" DECIMAL(18,6),
ADD COLUMN     "paymentsGross" DECIMAL(18,6),
ADD COLUMN     "paymentsRefunded" DECIMAL(18,6);
