import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { isTelegramKind, maskTelegramRow, encryptTelegramBotToken } from '@/lib/telegram';

export const runtime = 'nodejs';

// audit-batch-2 B2.b: use direct workspaceId column (lifted from project join).
// Global configs (workspaceId=null) only visible/editable by SYSTEM.

export async function GET() {
  const session = await requireSession();
  const ws = await scopeWorkspaceId(session);
  // D464 (HF-1): workspace rows are scoped to the caller's OWN workspace for EVERY
  // session — elevated no longer lists other tenants' configs. Elevated still sees the
  // GLOBAL (workspaceId=null) rows: their fate is a pending Jason ruling (HF-1 HOLD).
  const where = session.isElevated
    ? { OR: [{ workspaceId: null }, ...(ws === -1 ? [] : [{ workspaceId: ws }])] }
    : ws === -1 ? null : { workspaceId: ws };
  if (!where) return NextResponse.json({ ok: true, items: [] });
  const configs = await prisma.telegramConfig.findMany({ where, orderBy: { createdAt: 'asc' } });
  // H4 fix: never leak raw botToken via API. Preview only.
  return NextResponse.json({ ok: true, items: configs.map(maskTelegramRow) });
}

export async function POST(req: Request) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const body = await req.json().catch(() => ({}));
  const { name, kind = 'DEFAULT', botToken, chatId, enabled } = body || {};
  if (!name || !botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  // Kind is a bounded enum, never a free-form string.
  // IA/N0 (2026-08-12): PROJECT kind removed with the Project model.
  if (!isTelegramKind(kind)) return NextResponse.json({ ok: false, error: 'invalid-kind' }, { status: 400 });

  // Determine workspaceId: SYSTEM can create null (global); non-SYSTEM = active ws.
  const workspaceId: number | null = session.isElevated && body.workspaceId === null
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
