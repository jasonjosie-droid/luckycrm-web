-- DropForeignKey
ALTER TABLE "CampaignTopup" DROP CONSTRAINT "CampaignTopup_affiliateOfferId_fkey";

-- AlterTable
ALTER TABLE "CampaignTopup" ADD COLUMN     "destinationAccountId" INTEGER,
ALTER COLUMN "affiliateOfferId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "CampaignTopup_destinationAccountId_idx" ON "CampaignTopup"("destinationAccountId");

-- AddForeignKey
ALTER TABLE "CampaignTopup" ADD CONSTRAINT "CampaignTopup_affiliateOfferId_fkey" FOREIGN KEY ("affiliateOfferId") REFERENCES "AffiliateOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignTopup" ADD CONSTRAINT "CampaignTopup_destinationAccountId_fkey" FOREIGN KEY ("destinationAccountId") REFERENCES "TreasuryAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

