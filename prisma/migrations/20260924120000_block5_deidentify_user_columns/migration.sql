-- K-WHITEWASH Block 5 · de-identify the User table (D473 · D462 · D469 · D458/D468).
--
-- Drops the two hidden owner-tier columns and RENAMES the step-up 2FA secret
-- column for real. Every code path reading these was removed first (Block 2b/3 +
-- HF-1 removed the isSystem readers; Block 5 dropped the field + systemRoleActive).
--
-- 🟥 The step-up secret is a RENAME, NOT drop+add: Prisma's auto-diff would emit
-- `DROP COLUMN "mastermindSecret", ADD COLUMN "stepUpSecret"` (data loss). This
-- migration is hand-authored to RENAME so enrolled 2FA secrets survive
-- (D462/D473 GUARD: "losing the step-up 2FA secrets while renaming ⇒ FIX").

-- Drop the hidden owner-tier flag column (isSystem @map "isMastermind") — no readers left.
ALTER TABLE "User" DROP COLUMN "isMastermind";

-- Drop the dead systemRoleActive column — no readers anywhere.
ALTER TABLE "User" DROP COLUMN "systemRoleActive";

-- Rename the step-up 2FA secret column for real (data preserved).
ALTER TABLE "User" RENAME COLUMN "mastermindSecret" TO "stepUpSecret";
