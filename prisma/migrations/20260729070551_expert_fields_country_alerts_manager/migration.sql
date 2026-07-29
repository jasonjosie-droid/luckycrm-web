-- AlterTable
ALTER TABLE "GoogleAdsAccount" ADD COLUMN     "alertsTotal" INTEGER,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "isManager" BOOLEAN NOT NULL DEFAULT false;
