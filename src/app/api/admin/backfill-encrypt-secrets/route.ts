import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkCronToken } from '@/lib/cron/secret';
import { encryptWebhookSecret } from '@/lib/webhooks';
import { encryptTelegramBotToken } from '@/lib/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// H5 backfill (2026-08-03): populate Webhook.secretEnc + TelegramConfig.botTokenEnc
// for existing plaintext rows. Idempotent — skips rows whose enc column is
// already populated.
//
// Auth: reuses CRON_TOKEN (same pattern as /api/cron/*). Deploy.yml auto-POSTs
// after each `prisma migrate deploy` step so the H5 backfill happens the moment
// the columns exist. Jason can also curl manually:
//   curl -X POST -H "Authorization: Bearer $CRON_TOKEN" \
//     https://aff.luckycrm.net/api/admin/backfill-encrypt-secrets
//
// Runs inside the webapp container so it has access to the same Encryptor
// (aes-256-gcm key) the runtime uses for reads. The previous mjs script
// approach broke: production image has no tsx, .mjs can't require .ts modules.
export async function POST(req: Request) {
  const denied = checkCronToken(req);
  if (denied) return denied;

  const results = { webhookEncrypted: 0, telegramEncrypted: 0, errors: [] as string[] };

  const webhooks = await prisma.webhook.findMany({
    where: { secretEnc: null },
    select: { id: true, secret: true },
  });
  for (const w of webhooks) {
    if (!w.secret) continue;
    try {
      const enc = encryptWebhookSecret(w.secret);
      await prisma.webhook.update({ where: { id: w.id }, data: { secretEnc: enc } });
      results.webhookEncrypted++;
    } catch (err) {
      results.errors.push(`webhook#${w.id}: ${(err as Error).message}`);
    }
  }

  const configs = await prisma.telegramConfig.findMany({
    where: { botTokenEnc: null },
    select: { id: true, botToken: true },
  });
  for (const c of configs) {
    if (!c.botToken) continue;
    try {
      const enc = encryptTelegramBotToken(c.botToken);
      await prisma.telegramConfig.update({ where: { id: c.id }, data: { botTokenEnc: enc } });
      results.telegramEncrypted++;
    } catch (err) {
      results.errors.push(`telegram#${c.id}: ${(err as Error).message}`);
    }
  }

  return NextResponse.json({
    ok: results.errors.length === 0,
    ...results,
    webhookRemaining: webhooks.length - results.webhookEncrypted,
    telegramRemaining: configs.length - results.telegramEncrypted,
  });
}
