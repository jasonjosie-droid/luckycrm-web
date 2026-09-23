import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole, type Session } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { isTelegramKind, maskTelegramRow, encryptTelegramBotToken } from '@/lib/telegram';

export const runtime = 'nodejs';

// audit-batch-2 B2.b: verify config's workspaceId matches caller's active ws.
// D464 (Block 2a): EVERY session — incl. elevated — sees only configs in its OWN
// workspace (no cross-tenant bypass). Global (workspaceId=null) configs are not
// editable via this route by anyone now; their admin surface is Block 2b (logged).
async function findVisibleConfig(session: Session, id: number) {
  const config = await prisma.telegramConfig.findUnique({ where: { id } });
  if (!config) return null;
  if (config.workspaceId == null) return null; // global config — 2b admin surface
  const ws = await scopeWorkspaceId(session);
  if (ws === undefined || ws === -1) return null;
  return config.workspaceId === ws ? config : null;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const cfgId = Number(id);
  const existing = await findVisibleConfig(session, cfgId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['name', 'kind', 'botToken', 'chatId', 'enabled'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  // Enum-validate kind.
  if (data.kind !== undefined) {
    if (!isTelegramKind(data.kind)) return NextResponse.json({ ok: false, error: 'invalid-kind' }, { status: 400 });
  }
  // H5: when botToken is rotated via PUT, re-encrypt into botTokenEnc.
  if (typeof data.botToken === 'string') {
    data.botTokenEnc = encryptTelegramBotToken(data.botToken);
  }
  // IA/N0 (2026-08-12): projectId re-assign branch removed with the Project model.
  const updated = await prisma.telegramConfig.update({ where: { id: cfgId }, data });
  await audit(session, { action: 'TELEGRAM.UPDATE', target: 'telegram', targetId: updated.id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, config: maskTelegramRow(updated) });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const cfgId = Number(id);
  const existing = await findVisibleConfig(session, cfgId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.telegramConfig.delete({ where: { id: cfgId } });
  await audit(session, { action: 'TELEGRAM.DELETE', target: 'telegram', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
