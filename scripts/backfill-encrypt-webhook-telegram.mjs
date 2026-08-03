// H5 backfill (2026-08-03): one-time migration script to populate
// Webhook.secretEnc + TelegramConfig.botTokenEnc for existing plaintext rows.
//
// Run AFTER migration 20260803190000_h5_encrypt_webhook_telegram has applied.
// Safe to re-run — idempotent (skips rows whose enc column is already populated).
//
// Usage (from lucky-crm/):
//   node scripts/backfill-encrypt-webhook-telegram.mjs
//
// Post-run: a future migration will drop the plaintext columns and add NOT NULL
// to the enc columns. Do NOT drop until this script has succeeded for all rows.

import { PrismaClient } from '@prisma/client';
import { createRequire } from 'module';

// Re-use the shared Encryptor from src/lib/context-library/encryptor.ts.
// Node can't natively import TS — use tsx or the compiled output if present.
// If a pre-built dist exists we use it, otherwise require the ts loader.
const require = createRequire(import.meta.url);
let Encryptor;
try {
  // Prefer the compiled .next chunk if present (post-build).
  ({ Encryptor } = require('../src/lib/context-library/encryptor'));
} catch {
  // Fallback: dynamic ts-node/tsx loader — user must have it installed globally
  // or in devDependencies.
  console.error('Encryptor not directly loadable. Run via: npx tsx scripts/backfill-encrypt-webhook-telegram.mjs');
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  console.log('[H5] backfill Webhook.secretEnc + TelegramConfig.botTokenEnc');

  // Webhook backfill
  const webhooks = await prisma.webhook.findMany({
    where: { secretEnc: null },
    select: { id: true, secret: true },
  });
  console.log(`  ${webhooks.length} Webhook rows need encryption`);
  let webhookDone = 0;
  for (const w of webhooks) {
    if (!w.secret) continue;
    const enc = Encryptor.encrypt('aes-256-gcm', w.secret);
    await prisma.webhook.update({ where: { id: w.id }, data: { secretEnc: enc } });
    webhookDone++;
  }
  console.log(`  Webhook: ${webhookDone}/${webhooks.length} encrypted`);

  // TelegramConfig backfill
  const configs = await prisma.telegramConfig.findMany({
    where: { botTokenEnc: null },
    select: { id: true, botToken: true },
  });
  console.log(`  ${configs.length} TelegramConfig rows need encryption`);
  let configDone = 0;
  for (const c of configs) {
    if (!c.botToken) continue;
    const enc = Encryptor.encrypt('aes-256-gcm', c.botToken);
    await prisma.telegramConfig.update({ where: { id: c.id }, data: { botTokenEnc: enc } });
    configDone++;
  }
  console.log(`  TelegramConfig: ${configDone}/${configs.length} encrypted`);

  console.log('[H5] done. Verify with a test webhook + test telegram send.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
