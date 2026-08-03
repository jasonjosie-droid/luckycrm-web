-- H5 fix (2026-08-03): Webhook.secret + TelegramConfig.botToken were plaintext
-- at rest. DB dump/backup exposure yielded live HMAC signing keys (forge webhook
-- payloads) and live Telegram bot tokens (send-as-bot). Consistent with the
-- AiKey.keyEnc / CrawlerToken.tokenEnc / ProxyPool.proxyUrlEnc / PrepaidCard
-- .numberEnc convention already in this schema (AES-256-GCM via Encryptor).
--
-- Two-phase migration:
--   1. THIS FILE — add nullable *Enc columns. Reads fall back to plaintext
--      until backfill runs. Writes go to enc + plaintext during rollout.
--   2. Post-deploy — run scripts/backfill-encrypt-webhook-telegram.mjs to
--      populate enc for existing rows.
--   3. A LATER migration (out of scope for this session) drops the plaintext
--      columns and makes enc NOT NULL.
-- Additive so a rollback of the app code cannot lose the plaintext data.

ALTER TABLE "Webhook" ADD COLUMN IF NOT EXISTS "secretEnc" TEXT;
ALTER TABLE "TelegramConfig" ADD COLUMN IF NOT EXISTS "botTokenEnc" TEXT;
