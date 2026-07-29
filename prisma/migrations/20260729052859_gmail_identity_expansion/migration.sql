-- CreateTable
CREATE TABLE "GpmProfileGmailLink" (
    "id" SERIAL NOT NULL,
    "gpmProfileId" INTEGER NOT NULL,
    "loginEmailId" INTEGER NOT NULL,
    "authuserIndex" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "timesSeen" INTEGER NOT NULL DEFAULT 1,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "GpmProfileGmailLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GmailAccountAccess" (
    "id" SERIAL NOT NULL,
    "loginEmailId" INTEGER NOT NULL,
    "googleAdsAccountId" INTEGER NOT NULL,
    "authuserIndex" TEXT,
    "permissionLevel" TEXT,
    "role" TEXT NOT NULL DEFAULT 'STANDARD',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "timesSeen" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "GmailAccountAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GpmProfileGmailLink_loginEmailId_idx" ON "GpmProfileGmailLink"("loginEmailId");

-- CreateIndex
CREATE UNIQUE INDEX "GpmProfileGmailLink_gpmProfileId_loginEmailId_key" ON "GpmProfileGmailLink"("gpmProfileId", "loginEmailId");

-- CreateIndex
CREATE INDEX "GmailAccountAccess_googleAdsAccountId_idx" ON "GmailAccountAccess"("googleAdsAccountId");

-- CreateIndex
CREATE INDEX "GmailAccountAccess_loginEmailId_isPrimary_idx" ON "GmailAccountAccess"("loginEmailId", "isPrimary");

-- CreateIndex
CREATE UNIQUE INDEX "GmailAccountAccess_loginEmailId_googleAdsAccountId_key" ON "GmailAccountAccess"("loginEmailId", "googleAdsAccountId");

-- AddForeignKey
ALTER TABLE "GpmProfileGmailLink" ADD CONSTRAINT "GpmProfileGmailLink_gpmProfileId_fkey" FOREIGN KEY ("gpmProfileId") REFERENCES "GpmProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GpmProfileGmailLink" ADD CONSTRAINT "GpmProfileGmailLink_loginEmailId_fkey" FOREIGN KEY ("loginEmailId") REFERENCES "LoginEmail"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailAccountAccess" ADD CONSTRAINT "GmailAccountAccess_loginEmailId_fkey" FOREIGN KEY ("loginEmailId") REFERENCES "LoginEmail"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailAccountAccess" ADD CONSTRAINT "GmailAccountAccess_googleAdsAccountId_fkey" FOREIGN KEY ("googleAdsAccountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
