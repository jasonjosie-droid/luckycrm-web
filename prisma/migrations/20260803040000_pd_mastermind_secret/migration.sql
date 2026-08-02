-- P8 Workspace Go-Live P-D (2026-08-02)
-- MASTERMIND elevation step-up secret (separate TOTP from login 2FA).
-- Additive nullable column — no backfill. Enrolled on first /settings/identity-reveal.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mastermindSecret" TEXT;
