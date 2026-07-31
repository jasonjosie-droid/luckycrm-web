-- CreateTable
CREATE TABLE "MailResource" (
    "id" SERIAL NOT NULL,
    "seller" TEXT,
    "ownerName" TEXT,
    "profileName" TEXT,
    "createdDay" TEXT,
    "email" TEXT NOT NULL,
    "password" TEXT,
    "totpSecret" TEXT,
    "recoveryEmail" TEXT,
    "helloAlias" TEXT,
    "progress" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MailResource_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MailResource_email_key" ON "MailResource"("email");

-- CreateIndex
CREATE INDEX "MailResource_profileName_idx" ON "MailResource"("profileName");
