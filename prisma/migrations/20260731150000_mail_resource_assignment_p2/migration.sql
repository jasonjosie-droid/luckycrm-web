-- CreateTable
CREATE TABLE "MailResourceAssignment" (
    "id" SERIAL NOT NULL,
    "mailResourceId" INTEGER NOT NULL,
    "targetType" TEXT NOT NULL,
    "userId" INTEGER,
    "departmentId" INTEGER,
    "assignedRole" TEXT NOT NULL,
    "assignedBy" INTEGER,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MailResourceAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MailResourceAssignment_mailResourceId_idx" ON "MailResourceAssignment"("mailResourceId");

-- CreateIndex
CREATE INDEX "MailResourceAssignment_userId_assignedRole_idx" ON "MailResourceAssignment"("userId", "assignedRole");

-- CreateIndex
CREATE INDEX "MailResourceAssignment_departmentId_idx" ON "MailResourceAssignment"("departmentId");

-- AddForeignKey
ALTER TABLE "MailResourceAssignment" ADD CONSTRAINT "MailResourceAssignment_mailResourceId_fkey" FOREIGN KEY ("mailResourceId") REFERENCES "MailResource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MailResourceAssignment" ADD CONSTRAINT "MailResourceAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MailResourceAssignment" ADD CONSTRAINT "MailResourceAssignment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;
