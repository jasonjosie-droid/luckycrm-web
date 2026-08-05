-- L-4 accrual (2026-08-05) · AccountStatementPeriod additive migration.
-- Shape from plans/20260805-pandora/DATA_CONTRACT.md §4.
-- Purpose: preserve one row per (cid, year, month) instead of overwriting
-- GoogleAdsAccount.periodYear/periodMonth every sync (F-7). closedAt column
-- lets rollup.ts skip locked periods (N3 close-book, F-6 fix).
-- Rollback: DROP TABLE "AccountStatementPeriod";

CREATE TABLE IF NOT EXISTS "AccountStatementPeriod" (
    "id"              SERIAL PRIMARY KEY,
    "accountId"       INTEGER NOT NULL,
    "workspaceId"     INTEGER NOT NULL,
    "cid"             TEXT NOT NULL,
    "year"            INTEGER NOT NULL,
    "month"           INTEGER NOT NULL,
    "startingBalance" DECIMAL(18,6),
    "spendTotal"      DECIMAL(18,6),
    "adjustmentTotal" DECIMAL(18,6),
    "feesTotal"       DECIMAL(18,6),
    "paymentsTotal"   DECIMAL(18,6),
    "endingBalance"   DECIMAL(18,6),
    "convRateUsd"     DECIMAL(14,8),
    "convRateAt"      TIMESTAMP(3),
    "spendTotalUsd"   DECIMAL(18,6),
    "transactions"    JSONB,
    "closedAt"        TIMESTAMP(3),
    "lastSyncAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountStatementPeriod_accountId_fkey"
      FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AccountStatementPeriod_cid_year_month_key"
  ON "AccountStatementPeriod"("cid","year","month");

CREATE INDEX IF NOT EXISTS "AccountStatementPeriod_workspaceId_year_month_idx"
  ON "AccountStatementPeriod"("workspaceId","year","month");

CREATE INDEX IF NOT EXISTS "AccountStatementPeriod_accountId_year_month_idx"
  ON "AccountStatementPeriod"("accountId","year","month");
