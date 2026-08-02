-- billings-usd (2026-08-02) · Historical USD lock at sync time.
-- ADDITIVE ONLY: 8 new columns on GoogleAdsAccount. No ALTER on existing columns.
-- Every USD amount = native × convRateUsd, frozen at sync-upsert execution.
-- Wise mid-market rate via lib/util/wise-currency.ts (10min RAM cache).

ALTER TABLE "GoogleAdsAccount"
    ADD COLUMN "convRateAt"          TIMESTAMP(3),
    ADD COLUMN "spendTotalUsd"       DECIMAL(18, 6),
    ADD COLUMN "balanceAmountUsd"    DECIMAL(18, 6),
    ADD COLUMN "paymentsTotalUsd"    DECIMAL(18, 6),
    ADD COLUMN "netCostUsd"          DECIMAL(18, 6),
    ADD COLUMN "startingBalanceUsd"  DECIMAL(18, 6),
    ADD COLUMN "feesTotalUsd"        DECIMAL(18, 6),
    ADD COLUMN "adjustmentTotalUsd"  DECIMAL(18, 6);
