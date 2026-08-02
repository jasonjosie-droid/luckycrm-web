-- P8 Workspace Go-Live P1a (2026-08-02)
-- Adds: User.emailVerified/isMastermind/systemRoleActive, Membership.canViewTeam,
--       EmailOtp/Invite/LppToken models. Rename legacy roles to FOUNDER/LEADER/MEMBER.
--       Seed MASTERMIND_ROOT workspace + Jason FOUNDER membership.

-- 1. User: add new columns
ALTER TABLE "User" ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "isMastermind" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "systemRoleActive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'MEMBER';

-- 2. Membership: add canViewTeam flag
ALTER TABLE "Membership" ADD COLUMN "canViewTeam" BOOLEAN NOT NULL DEFAULT false;

-- 3. EmailOtp
CREATE TABLE "EmailOtp" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "otpHash" TEXT NOT NULL,
  "purpose" TEXT NOT NULL DEFAULT 'signup',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmailOtp_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EmailOtp_userId_purpose_idx" ON "EmailOtp"("userId", "purpose");
CREATE INDEX "EmailOtp_expiresAt_idx" ON "EmailOtp"("expiresAt");
ALTER TABLE "EmailOtp" ADD CONSTRAINT "EmailOtp_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Invite
CREATE TABLE "Invite" (
  "code" TEXT NOT NULL,
  "workspaceId" INTEGER NOT NULL,
  "invitedRole" TEXT NOT NULL DEFAULT 'MEMBER',
  "invitedById" INTEGER NOT NULL,
  "maxUses" INTEGER NOT NULL DEFAULT 1,
  "usedCount" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Invite_pkey" PRIMARY KEY ("code")
);
CREATE INDEX "Invite_workspaceId_idx" ON "Invite"("workspaceId");
CREATE INDEX "Invite_expiresAt_idx" ON "Invite"("expiresAt");
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_invitedById_fkey"
  FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 5. LppToken (per-user × workspace, 1 token = 1 workspace)
CREATE TABLE "LppToken" (
  "id" SERIAL NOT NULL,
  "userId" INTEGER NOT NULL,
  "workspaceId" INTEGER NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "tokenPrefix" TEXT NOT NULL,
  "label" TEXT,
  "lastUsedAt" TIMESTAMP(3),
  "ipLastSeen" TEXT,
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LppToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LppToken_tokenHash_key" ON "LppToken"("tokenHash");
CREATE INDEX "LppToken_userId_workspaceId_idx" ON "LppToken"("userId", "workspaceId");
CREATE INDEX "LppToken_workspaceId_idx" ON "LppToken"("workspaceId");
ALTER TABLE "LppToken" ADD CONSTRAINT "LppToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LppToken" ADD CONSTRAINT "LppToken_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. Data migration: rename legacy roles → new canonical
UPDATE "User" SET "role" = 'FOUNDER' WHERE "role" = 'OWNER';
UPDATE "User" SET "role" = 'LEADER'  WHERE "role" IN ('ADMIN', 'MANAGER');
UPDATE "User" SET "role" = 'MEMBER'  WHERE "role" NOT IN ('FOUNDER', 'LEADER', 'MEMBER');

UPDATE "Membership" SET "role" = 'FOUNDER' WHERE "role" = 'OWNER';
UPDATE "Membership" SET "role" = 'LEADER'  WHERE "role" IN ('ADMIN', 'MANAGER');
UPDATE "Membership" SET "role" = 'MEMBER'  WHERE "role" NOT IN ('FOUNDER', 'LEADER', 'MEMBER');

-- 7. Existing users: auto-verify email (assumed valid — pre-goLive state)
UPDATE "User" SET "emailVerified" = true;

-- 8. Elevate FOUNDER users to MASTERMIND system role (Jason bootstrap)
UPDATE "User" SET "isMastermind" = true WHERE "role" = 'FOUNDER';

-- 9. Seed MASTERMIND_ROOT workspace (idempotent)
INSERT INTO "Workspace" ("slug", "name", "status", "planTier", "createdBy", "updatedAt")
SELECT 'mastermind-root', 'MASTERMIND', 'ACTIVE', 'STANDARD',
       (SELECT "id" FROM "User" WHERE "isMastermind" = true ORDER BY "id" LIMIT 1),
       CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Workspace" WHERE "slug" = 'mastermind-root');

-- 10. Ensure every MASTERMIND user has FOUNDER membership in MASTERMIND_ROOT
INSERT INTO "Membership" ("userId", "workspaceId", "role", "canViewTeam", "isDefault", "createdAt")
SELECT u."id", w."id", 'FOUNDER', true, false, CURRENT_TIMESTAMP
FROM "User" u
CROSS JOIN "Workspace" w
WHERE u."isMastermind" = true
  AND w."slug" = 'mastermind-root'
  AND NOT EXISTS (
    SELECT 1 FROM "Membership" m
    WHERE m."userId" = u."id" AND m."workspaceId" = w."id"
  );
