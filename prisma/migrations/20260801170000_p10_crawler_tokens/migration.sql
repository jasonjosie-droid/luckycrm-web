-- P10 Crawler Tokens (2026-08-01)
-- LKCRM-only manual token input for platforms cần auth (UpPromote Bearer).
-- tokenEnc = AES-256-GCM via key-encryptor.

CREATE TABLE "CrawlerToken" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "label" TEXT,
    "tokenEnc" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "addedBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrawlerToken_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrawlerToken_platform_active_idx" ON "CrawlerToken"("platform", "active");
