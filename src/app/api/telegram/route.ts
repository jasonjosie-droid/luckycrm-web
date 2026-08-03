import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { visibleProjectsFilter } from '@/lib/access';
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
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { name, kind = 'DEFAULT', botToken, chatId, projectId, enabled } = body || {};
  if (!name || !botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  // Kind is a bounded enum, never a free-form string. SECURITY is a SYSTEM-only
  // channel — non-SYSTEM callers cannot self-provision into the platform-wide
  // access-probe telemetry (fix for C1: tenant ADMIN Telegram SECURITY spoofing).
  if (!isTelegramKind(kind)) return NextResponse.json({ ok: false, error: 'invalid-kind' }, { status: 400 });
  if (kind === 'SECURITY' && !session.isSystem) {
    return NextResponse.json({ ok: false, error: 'security-kind-system-only' }, { status: 403 });
  }

  // Determine workspaceId: SYSTEM can create null (global); non-SYSTEM = active ws.
  let workspaceId: number | null;
  if (session.isSystem && (body.workspaceId === null || body.workspaceId === undefined && projectId == null)) {
    // SYSTEM creating global DEFAULT/SECURITY config
    workspaceId = body.workspaceId === null ? null : (projectId == null ? null : await writeWorkspaceId(session));
  } else {
    workspaceId = await writeWorkspaceId(session);
  }

  // Verify projectId (if given) belongs to caller's workspace.
  if (projectId != null) {
    const projFilter = await visibleProjectsFilter(session);
    const proj = await prisma.project.findFirst({ where: { AND: [{ id: Number(projectId) }, projFilter] }, select: { id: true, workspaceId: true } });
    if (!proj) return NextResponse.json({ ok: false, error: 'project-not-visible' }, { status: 400 });
    // Auto-sync workspaceId to project's ws for consistency.
    workspaceId = proj.workspaceId;
  }

  // H5: encrypt botToken. Plaintext also stored during rollout; dropped in a
  // later migration once backfill script has processed legacy rows.
  const created = await prisma.telegramConfig.create({
    data: {
      workspaceId, name, kind,
      botToken,
      botTokenEnc: encryptTelegramBotToken(botToken),
      chatId, projectId: projectId ?? null, enabled: enabled !== false,
    },
  });
  await audit(session, { action: 'TELEGRAM.CREATE', target: 'telegram', targetId: created.id, meta: { name, kind, chatId, workspaceId }, ip: ipFromRequest(req) });
  // H4: mask botToken in response — caller supplied it, no need to echo back.
  return NextResponse.json({ ok: true, config: maskTelegramRow(created) });
}
