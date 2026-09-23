// K3c-ACT-UI (2026-08-29 · D297·D301·D307·D128) — TelegramConfig digest CRUD.
//
// Gate:
//   GET  · FOUNDER OR (LEADER + hasPermission(activity_log)) — view existing config
//   POST · FOUNDER only (edit) — banner đỏ P10 khi đổi channel (client shows)
//
// Model: TelegramConfig kind='ACTIVITY_DIGEST', workspaceId scoped, one row per
// workspace. Fields: chatId, scheduleTime "HH:MM" (Asia/Ho_Chi_Minh), enabled,
// botToken (AES-GCM enc via encryptTelegramBotToken).
//
// Response strip botToken (H4 · maskTelegramRow). Return botTokenPreview only.

import { requireSession } from '@/lib/auth';
import {
  requireActivityLogRead,
  requireActivityDigestEdit,
  canEditActivityDigest,
} from '@/lib/rbac-gate';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { prisma } from '@/lib/db';
import {
  encryptTelegramBotToken,
  maskTelegramRow,
} from '@/lib/telegram';
import { audit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SCHEDULE_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET() {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  if (!workspace && !session.isElevated) {
    return Response.json({ error: 'no-workspace' }, { status: 403 });
  }
  // K3c-ACT-UI · gate qua helper rbac-gate (K6-α M5 · RULE-3).
  const guard = await requireActivityLogRead(session);
  if (guard instanceof Response) return guard;
  const isFounder = await canEditActivityDigest(session);
  const wsId = workspace?.id;
  if (wsId == null) {
    // SYSTEM without active ws — return empty (no config to show).
    return Response.json({ config: null, canEdit: isFounder });
  }
  const row = await prisma.telegramConfig.findFirst({
    where: { workspaceId: wsId, kind: 'ACTIVITY_DIGEST' },
    orderBy: [{ id: 'asc' }],
  });
  return Response.json({
    config: row ? maskTelegramRow(row) : null,
    canEdit: isFounder,
  });
}

type UpsertBody = {
  chatId?: unknown;
  scheduleTime?: unknown;
  enabled?: unknown;
  botToken?: unknown;
  name?: unknown;
};

export async function POST(req: Request) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  if (!workspace) {
    return Response.json({ error: 'no-workspace' }, { status: 403 });
  }
  // K3c-ACT-UI · digest edit = FOUNDER only qua helper.
  const guard = await requireActivityDigestEdit(session);
  if (guard instanceof Response) return guard;
  const wsId = workspace.id;
  let body: UpsertBody;
  try {
    body = (await req.json()) as UpsertBody;
  } catch {
    return Response.json({ error: 'invalid-json' }, { status: 400 });
  }
  const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
  const scheduleTime = typeof body.scheduleTime === 'string' ? body.scheduleTime.trim() : '';
  const enabled = body.enabled === undefined ? true : !!body.enabled;
  const botTokenRaw = typeof body.botToken === 'string' ? body.botToken.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : 'Activity Digest';
  if (!chatId) return Response.json({ error: 'chatId-required' }, { status: 400 });
  if (!SCHEDULE_TIME_RE.test(scheduleTime)) {
    return Response.json({ error: 'scheduleTime-invalid', hint: 'HH:MM 24h' }, { status: 400 });
  }
  const existing = await prisma.telegramConfig.findFirst({
    where: { workspaceId: wsId, kind: 'ACTIVITY_DIGEST' },
  });
  const channelChanged = existing != null && existing.chatId !== chatId;
  let row;
  if (existing) {
    // Update — botToken only rotated if caller provides non-empty (do not wipe on omit).
    const data: Record<string, unknown> = {
      chatId,
      scheduleTime,
      enabled,
      name,
      updatedAt: new Date(),
    };
    if (botTokenRaw) {
      data.botToken = botTokenRaw;
      data.botTokenEnc = encryptTelegramBotToken(botTokenRaw);
    }
    row = await prisma.telegramConfig.update({ where: { id: existing.id }, data });
  } else {
    if (!botTokenRaw) {
      return Response.json({ error: 'botToken-required-on-create' }, { status: 400 });
    }
    row = await prisma.telegramConfig.create({
      data: {
        workspaceId: wsId,
        kind: 'ACTIVITY_DIGEST',
        name,
        chatId,
        botToken: botTokenRaw,
        botTokenEnc: encryptTelegramBotToken(botTokenRaw),
        enabled,
        scheduleTime,
      },
    });
  }
  await audit(session, {
    action: 'activity_digest_config_upsert',
    target: 'TelegramConfig',
    targetId: row.id,
    meta: { workspaceId: wsId, channelChanged, enabled },
  });
  return Response.json({
    config: maskTelegramRow(row),
    channelChanged,
  });
}
