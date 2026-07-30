-- P6 Treasury Foundation — 5 models cho cash-flow ledger.
-- Map: FundContribution←Sheet1, Expense←Sheet2, CampaignTopup←Sheet5, PrepaidCard+CardAssignment←Sheet10

-- FundContribution: nguồn quỹ (contributions).
CREATE TABLE "FundContribution" (
    "id" SERIAL PRIMARY KEY,
    "workspaceId" INTEGER,
    "date" TEXT NOT NULL,
    "amount" DECIMAL(18,6) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "contributor" TEXT NOT NULL,
    "rateUsd" DECIMAL(14,8),
    "note" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE INDEX "FundContribution_workspaceId_date_idx" ON "FundContribution"("workspaceId", "date");
CREATE INDEX "FundContribution_contributor_idx" ON "FundContribution"("contributor");

-- Expense: daily expense log.
CREATE TABLE "Expense" (
    "id" SERIAL PRIMARY KEY,
    "workspaceId" INTEGER,
    "date" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(18,6) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "amountUsd" DECIMAL(18,6),
    "rateUsd" DECIMAL(14,8),
    "paidBy" TEXT NOT NULL,
    "affiliateOfferId" INTEGER,
    "note" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Expense_affiliateOfferId_fkey" FOREIGN KEY ("affiliateOfferId") REFERENCES "AffiliateOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "Expense_workspaceId_date_idx" ON "Expense"("workspaceId", "date");
CREATE INDEX "Expense_category_idx" ON "Expense"("category");
CREATE INDEX "Expense_affiliateOfferId_idx" ON "Expense"("affiliateOfferId");

-- CampaignTopup: monthly topup per project matrix (sheet 5 xlsx).
CREATE TABLE "CampaignTopup" (
    "id" SERIAL PRIMARY KEY,
    "workspaceId" INTEGER,
    "date" TEXT NOT NULL,
    "affiliateOfferId" INTEGER NOT NULL,
    "cid" TEXT,
    "accountType" TEXT NOT NULL DEFAULT 'Ngưỡng',
    "amount" DECIMAL(18,6) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "amountUsd" DECIMAL(18,6),
    "rateUsd" DECIMAL(14,8),
    "feeAmount" DECIMAL(18,6),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "fundContributionId" INTEGER,
    "paidBy" TEXT,
    "note" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CampaignTopup_affiliateOfferId_fkey" FOREIGN KEY ("affiliateOfferId") REFERENCES "AffiliateOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CampaignTopup_fundContributionId_fkey" FOREIGN KEY ("fundContributionId") REFERENCES "FundContribution"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "CampaignTopup_workspaceId_date_idx" ON "CampaignTopup"("workspaceId", "date");
CREATE INDEX "CampaignTopup_affiliateOfferId_date_idx" ON "CampaignTopup"("affiliateOfferId", "date");
CREATE INDEX "CampaignTopup_cid_idx" ON "CampaignTopup"("cid");
CREATE INDEX "CampaignTopup_status_idx" ON "CampaignTopup"("status");

-- PrepaidCard: card registry với sensitive fields encrypted.
CREATE TABLE "PrepaidCard" (
    "id" SERIAL PRIMARY KEY,
    "workspaceId" INTEGER,
    "label" TEXT NOT NULL,
    "bin" TEXT,
    "last4" TEXT,
    "numberEnc" TEXT,
    "expiry" TEXT,
    "cvcEnc" TEXT,
    "brand" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3)
);

CREATE INDEX "PrepaidCard_workspaceId_status_idx" ON "PrepaidCard"("workspaceId", "status");
CREATE INDEX "PrepaidCard_label_idx" ON "PrepaidCard"("label");

-- CardAssignment: M:M card ↔ employee.
CREATE TABLE "CardAssignment" (
    "id" SERIAL PRIMARY KEY,
    "cardId" INTEGER NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "note" TEXT,
    CONSTRAINT "CardAssignment_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "PrepaidCard"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CardAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CardAssignment_cardId_employeeId_assignedAt_key" ON "CardAssignment"("cardId", "employeeId", "assignedAt");
CREATE INDEX "CardAssignment_employeeId_revokedAt_idx" ON "CardAssignment"("employeeId", "revokedAt");
CREATE INDEX "CardAssignment_cardId_revokedAt_idx" ON "CardAssignment"("cardId", "revokedAt");
