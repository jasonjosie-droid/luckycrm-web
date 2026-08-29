-- K3c-ACT-UI (2026-08-29 · D297·D301·D307 · PLAN §14.3 G4 · MASTER granted own
-- migration DRIFT #7 adjudication) — add scheduleTime + lastSentAt columns to
-- TelegramConfig for kind='ACTIVITY_DIGEST' per-workspace digest scheduling.
--
-- Additive change · idempotent · no data loss (existing rows keep NULL).
-- Independent of K4a wave-3 migration (CommissionEntry.expectedAt) — can land
-- in any order (D303 landing serial).

ALTER TABLE "TelegramConfig" ADD COLUMN "scheduleTime" TEXT DEFAULT '13:00';
ALTER TABLE "TelegramConfig" ADD COLUMN "lastSentAt" TIMESTAMP(3);
