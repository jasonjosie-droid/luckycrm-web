-- AU4 (2026-08-02) — BillingSnapshot USD frozen columns + backfill from parent account.
--
-- Adds 4 columns: convRateUsd, convRateAt, balanceAmountUsd, totalSpendAmountUsd.
-- All nullable — snapshots before Wise sync (or where Wise fetch fails) remain null.
--
-- Backfill strategy (best-effort, non-authoritative for historical fidelity):
--   For each existing snapshot, if the parent GoogleAdsAccount has a convRateUsd
--   (from the billings-usd sync ran 2026-08-02+), copy that rate + captured-at
--   and compute USD values from the snapshot's native amounts.
--   ⚠ This uses CURRENT rate for HISTORICAL snapshots — approximation only. Any
--   future snapshot will freeze its own rate at capture time (accurate).

ALTER TABLE "BillingSnapshot" ADD COLUMN "convRateUsd"         DECIMAL(14, 8);
ALTER TABLE "BillingSnapshot" ADD COLUMN "convRateAt"          TIMESTAMP(3);
ALTER TABLE "BillingSnapshot" ADD COLUMN "balanceAmountUsd"    DECIMAL(18, 6);
ALTER TABLE "BillingSnapshot" ADD COLUMN "totalSpendAmountUsd" DECIMAL(18, 6);

-- Backfill existing snapshots (best-effort) using parent account's latest rate.
UPDATE "BillingSnapshot" s
SET
  "convRateUsd"         = a."convRateUsd",
  "convRateAt"          = a."convRateAt",
  "balanceAmountUsd"    = CASE WHEN a."convRateUsd" IS NOT NULL AND s."balanceAmount"    IS NOT NULL
                               THEN ROUND(s."balanceAmount"    * a."convRateUsd", 6) END,
  "totalSpendAmountUsd" = CASE WHEN a."convRateUsd" IS NOT NULL AND s."totalSpendAmount" IS NOT NULL
                               THEN ROUND(s."totalSpendAmount" * a."convRateUsd", 6) END
FROM "GoogleAdsAccount" a
WHERE s."accountId" = a."id"
  AND a."convRateUsd" IS NOT NULL;
