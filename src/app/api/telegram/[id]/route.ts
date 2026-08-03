import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole, type Session } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { visibleProjectsFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';
import { isTelegramKind, maskTelegramRow, encryptTelegramBotToken } from '@/lib/telegram';

export const runtime = 'nodejs';

// audit-batch-2 B2.b: verify config's workspaceId matches caller's active ws.
// Global configs (workspaceId=null) SYSTEM only.
async function findVisibleConfig(session: Session, id: number) {
  const config = await prisma.telegramConfig.findUnique({ where: { id } });
  if (!config) return null;
  if (session.isSystem) return config;
  if (config.workspaceId == null) return null; // global = SYSTEM only
  const ws = await scopeWorkspaceId(session);
  if (ws === undefined || ws === -1) return null;
  return config.workspaceId === ws ? config : null;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const cfgId = Number(id);
  const existing = await findVisibleConfig(session, cfgId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['name', 'kind', 'botToken', 'chatId', 'enabled'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  // Enum-validate kind + SECURITY is SYSTEM-only (C1 fix, mirrors POST).
  if (data.kind !== undefined) {
    if (!isTelegramKind(data.kind)) return NextResponse.json({ ok: false, error: 'invalid-kind' }, { status: 400 });
    if (data.kind === 'SECURITY' && !session.isSystem) {
      return NextResponse.json({ ok: false, error: 'security-kind-system-only' }, { status: 403 });
    }
  }
  // H5: when botToken is rotated via PUT, re-encrypt into botTokenEnc.
  if (typeof data.botToken === 'string') {
    data.botTokenEnc = encryptTelegramBotToken(data.botToken);
  }
  // Re-assign projectId requires new project also visible + SYSTEM-only for null (global).
  if (body.projectId !== undefined) {
    if (body.projectId == null) {
      if (!session.isSystem) return NextResponse.json({ ok: false, error: 'system-only-for-null-project' }, { status: 403 });
      data.projectId = null;
    } else {
      const projFilter = await visibleProjectsFilter(session);
      const proj = await prisma.project.findFirst({ where: { AND: [{ id: Number(body.projectId) }, projFilter] }, select: { id: true, workspaceId: true } });
      if (!proj) return NextResponse.json({ ok: false, error: 'project-not-visible' }, { status: 400 });
      data.projectId = Number(body.projectId);
      // Keep workspaceId consistent with new project.
      data.workspaceId = proj.workspaceId;
    }
  }
  const updated = await prisma.telegramConfig.update({ where: { id: cfgId }, data });
  await audit(session, { action: 'TELEGRAM.UPDATE', target: 'telegram', targetId: updated.id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, config: maskTelegramRow(updated) });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const cfgId = Number(id);
  const existing = await findVisibleConfig(session, cfgId);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.telegramConfig.delete({ where: { id: cfgId } });
  await audit(session, { action: 'TELEGRAM.DELETE', target: 'telegram', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
