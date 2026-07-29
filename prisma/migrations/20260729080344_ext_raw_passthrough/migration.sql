-- AlterTable
ALTER TABLE "GoogleAdsAccount" ADD COLUMN     "extRaw" JSONB,
ADD COLUMN     "extRawAt" TIMESTAMP(3),
ADD COLUMN     "extRawVersion" TEXT;
