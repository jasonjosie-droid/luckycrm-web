-- AlterTable
ALTER TABLE "GoogleAdsAccount" ADD COLUMN     "refLinkId" INTEGER;

-- AlterTable
ALTER TABLE "CommissionEntry" ADD COLUMN     "participationId" INTEGER,
ADD COLUMN     "refLinkId" INTEGER,
ADD COLUMN     "viaCodeAtRecord" VARCHAR(255);

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "participationId" INTEGER,
ADD COLUMN     "refLinkId" INTEGER;

-- AlterTable
ALTER TABLE "CampaignTopup" ADD COLUMN     "participationId" INTEGER,
ADD COLUMN     "refLinkId" INTEGER;

-- CreateTable
CREATE TABLE "AffiliateProfile" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "ownerUserId" INTEGER NOT NULL,
    "profileCode" VARCHAR(32) NOT NULL,
    "fullName" VARCHAR(255) NOT NULL,
    "firstName" VARCHAR(120),
    "lastName" VARCHAR(120),
    "mail" VARCHAR(255),
    "paypalMail" VARCHAR(255),
    "address1" VARCHAR(500),
    "phone1" VARCHAR(64),
    "address2" VARCHAR(500),
    "phone2" VARCHAR(64),
    "facebook" VARCHAR(255),
    "instagram" VARCHAR(255),
    "youtube" VARCHAR(255),
    "tiktok" VARCHAR(255),
    "twitter" VARCHAR(255),
    "linkedin" VARCHAR(255),
    "companyName" VARCHAR(255),
    "companyWebsite" VARCHAR(255),
    "aboutMe" TEXT,
    "howPromote" TEXT,
    "whyJoin" TEXT,
    "status" VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AffiliateProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AffiliateNetworkAccount" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "profileId" INTEGER NOT NULL,
    "networkKey" VARCHAR(64) NOT NULL,
    "selfHostedOfferId" INTEGER,
    "loginEmail" VARCHAR(255),
    "passwordEnc" TEXT,
    "payoutMethod" VARCHAR(64),
    "payoutDestination" VARCHAR(255),
    "approvalStatus" VARCHAR(32),
    "registeredAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AffiliateNetworkAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferDomainPrefix" (
    "id" SERIAL NOT NULL,
    "rootDomain" VARCHAR(255) NOT NULL,
    "code" VARCHAR(8) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OfferDomainPrefix_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfferProfileParticipation" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "offerId" INTEGER NOT NULL,
    "profileId" INTEGER NOT NULL,
    "networkAccountId" INTEGER NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "regStatus" VARCHAR(16),
    "registeredAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfferProfileParticipation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefLink" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "participationId" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "currentViaCode" VARCHAR(255),
    "fullUrl" VARCHAR(2048),
    "label" VARCHAR(255),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RefLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefLinkViaHistory" (
    "id" SERIAL NOT NULL,
    "refLinkId" INTEGER NOT NULL,
    "viaCode" VARCHAR(255) NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validTo" TIMESTAMP(3),
    "changedByUserId" INTEGER,

    CONSTRAINT "RefLinkViaHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AffiliateProfile_profileCode_key" ON "AffiliateProfile"("profileCode");

-- CreateIndex
CREATE INDEX "AffiliateProfile_workspaceId_ownerUserId_idx" ON "AffiliateProfile"("workspaceId", "ownerUserId");

-- CreateIndex
CREATE INDEX "AffiliateProfile_workspaceId_status_idx" ON "AffiliateProfile"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "AffiliateNetworkAccount_workspaceId_profileId_idx" ON "AffiliateNetworkAccount"("workspaceId", "profileId");

-- CreateIndex
CREATE INDEX "AffiliateNetworkAccount_selfHostedOfferId_idx" ON "AffiliateNetworkAccount"("selfHostedOfferId");

-- CreateIndex
CREATE UNIQUE INDEX "AffiliateNetworkAccount_profileId_networkKey_selfHostedOffe_key" ON "AffiliateNetworkAccount"("profileId", "networkKey", "selfHostedOfferId");

-- CreateIndex
CREATE UNIQUE INDEX "OfferDomainPrefix_rootDomain_key" ON "OfferDomainPrefix"("rootDomain");

-- CreateIndex
CREATE UNIQUE INDEX "OfferDomainPrefix_code_key" ON "OfferDomainPrefix"("code");

-- CreateIndex
CREATE UNIQUE INDEX "OfferProfileParticipation_code_key" ON "OfferProfileParticipation"("code");

-- CreateIndex
CREATE INDEX "OfferProfileParticipation_workspaceId_profileId_idx" ON "OfferProfileParticipation"("workspaceId", "profileId");

-- CreateIndex
CREATE INDEX "OfferProfileParticipation_workspaceId_offerId_idx" ON "OfferProfileParticipation"("workspaceId", "offerId");

-- CreateIndex
CREATE INDEX "OfferProfileParticipation_networkAccountId_idx" ON "OfferProfileParticipation"("networkAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "OfferProfileParticipation_offerId_profileId_key" ON "OfferProfileParticipation"("offerId", "profileId");

-- CreateIndex
CREATE UNIQUE INDEX "RefLink_code_key" ON "RefLink"("code");

-- CreateIndex
CREATE INDEX "RefLink_workspaceId_idx" ON "RefLink"("workspaceId");

-- CreateIndex
CREATE INDEX "RefLink_participationId_active_idx" ON "RefLink"("participationId", "active");

-- CreateIndex
CREATE INDEX "RefLink_currentViaCode_idx" ON "RefLink"("currentViaCode");

-- CreateIndex
CREATE UNIQUE INDEX "RefLink_participationId_seq_key" ON "RefLink"("participationId", "seq");

-- CreateIndex
CREATE INDEX "RefLinkViaHistory_refLinkId_validFrom_idx" ON "RefLinkViaHistory"("refLinkId", "validFrom");

-- CreateIndex
CREATE INDEX "GoogleAdsAccount_workspaceId_refLinkId_idx" ON "GoogleAdsAccount"("workspaceId", "refLinkId");

-- CreateIndex
CREATE INDEX "CommissionEntry_refLinkId_earnedMonth_idx" ON "CommissionEntry"("refLinkId", "earnedMonth");

-- CreateIndex
CREATE INDEX "CommissionEntry_participationId_earnedMonth_idx" ON "CommissionEntry"("participationId", "earnedMonth");

-- CreateIndex
CREATE INDEX "Expense_refLinkId_idx" ON "Expense"("refLinkId");

-- CreateIndex
CREATE INDEX "Expense_participationId_idx" ON "Expense"("participationId");

-- CreateIndex
CREATE INDEX "CampaignTopup_refLinkId_date_idx" ON "CampaignTopup"("refLinkId", "date");

-- CreateIndex
CREATE INDEX "CampaignTopup_participationId_date_idx" ON "CampaignTopup"("participationId", "date");

-- AddForeignKey
ALTER TABLE "GoogleAdsAccount" ADD CONSTRAINT "GoogleAdsAccount_refLinkId_fkey" FOREIGN KEY ("refLinkId") REFERENCES "RefLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommissionEntry" ADD CONSTRAINT "CommissionEntry_refLinkId_fkey" FOREIGN KEY ("refLinkId") REFERENCES "RefLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommissionEntry" ADD CONSTRAINT "CommissionEntry_participationId_fkey" FOREIGN KEY ("participationId") REFERENCES "OfferProfileParticipation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_refLinkId_fkey" FOREIGN KEY ("refLinkId") REFERENCES "RefLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_participationId_fkey" FOREIGN KEY ("participationId") REFERENCES "OfferProfileParticipation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignTopup" ADD CONSTRAINT "CampaignTopup_refLinkId_fkey" FOREIGN KEY ("refLinkId") REFERENCES "RefLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignTopup" ADD CONSTRAINT "CampaignTopup_participationId_fkey" FOREIGN KEY ("participationId") REFERENCES "OfferProfileParticipation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffiliateProfile" ADD CONSTRAINT "AffiliateProfile_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffiliateProfile" ADD CONSTRAINT "AffiliateProfile_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffiliateNetworkAccount" ADD CONSTRAINT "AffiliateNetworkAccount_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffiliateNetworkAccount" ADD CONSTRAINT "AffiliateNetworkAccount_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "AffiliateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffiliateNetworkAccount" ADD CONSTRAINT "AffiliateNetworkAccount_selfHostedOfferId_fkey" FOREIGN KEY ("selfHostedOfferId") REFERENCES "AffiliateOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferProfileParticipation" ADD CONSTRAINT "OfferProfileParticipation_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferProfileParticipation" ADD CONSTRAINT "OfferProfileParticipation_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "AffiliateOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferProfileParticipation" ADD CONSTRAINT "OfferProfileParticipation_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "AffiliateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfferProfileParticipation" ADD CONSTRAINT "OfferProfileParticipation_networkAccountId_fkey" FOREIGN KEY ("networkAccountId") REFERENCES "AffiliateNetworkAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefLink" ADD CONSTRAINT "RefLink_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefLink" ADD CONSTRAINT "RefLink_participationId_fkey" FOREIGN KEY ("participationId") REFERENCES "OfferProfileParticipation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefLinkViaHistory" ADD CONSTRAINT "RefLinkViaHistory_refLinkId_fkey" FOREIGN KEY ("refLinkId") REFERENCES "RefLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefLinkViaHistory" ADD CONSTRAINT "RefLinkViaHistory_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

