import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { isTelegramKind, maskTelegramRow, encryptTelegramBotToken } from '@/lib/telegram';

export const runtime = 'nodejs';

// audit-batch-2 B2.b: use direct workspaceId column (lifted from project join).
// Global configs (workspaceId=null) only visible/editable by SYSTEM.

export async function GET() {
  const session = await requireSession();
  if (session.isSystem) {
    const configs = await prisma.telegramConfig.findMany({ orderBy: { createdAt: 'asc' } });
    // H4 fix: never leak raw botToken via API. Preview only.
    return NextResponse.json({ ok: true, items: configs.map(maskTelegramRow) });
  }
  const ws = await scopeWorkspaceId(session);
  if (ws === undefined || ws === -1) return NextResponse.json({ ok: true, items: [] });
  const configs = await prisma.telegramConfig.findMany({
    where: { workspaceId: ws },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json({ ok: true, items: configs.map(maskTelegramRow) });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'FOUNDER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { name, kind = 'DEFAULT', botToken, chatId, enabled } = body || {};
  if (!name || !botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  // Kind is a bounded enum, never a free-form string. SECURITY is a SYSTEM-only
  // channel — non-SYSTEM callers cannot self-provision into the platform-wide
  // access-probe telemetry (fix for C1: tenant FOUNDER Telegram SECURITY spoofing).
  // IA/N0 (2026-08-12): PROJECT kind removed with the Project model.
  if (!isTelegramKind(kind)) return NextResponse.json({ ok: false, error: 'invalid-kind' }, { status: 400 });
  if (kind === 'SECURITY' && !session.isSystem) {
    return NextResponse.json({ ok: false, error: 'security-kind-system-only' }, { status: 403 });
  }

  // Determine workspaceId: SYSTEM can create null (global); non-SYSTEM = active ws.
  const workspaceId: number | null = session.isSystem && body.workspaceId === null
    ? null
    : await writeWorkspaceId(session);

  // H5: encrypt botToken. Plaintext also stored during rollout; dropped in a
  // later migration once backfill script has processed legacy rows.
  const created = await prisma.telegramConfig.create({
    data: {
      workspaceId, name, kind,
      botToken,
      botTokenEnc: encryptTelegramBotToken(botToken),
      chatId, enabled: enabled !== false,
    },
  });
  await audit(session, { action: 'TELEGRAM.CREATE', target: 'telegram', targetId: created.id, meta: { name, kind, chatId, workspaceId }, ip: ipFromRequest(req) });
  // H4: mask botToken in response — caller supplied it, no need to echo back.
  return NextResponse.json({ ok: true, config: maskTelegramRow(created) });
}
