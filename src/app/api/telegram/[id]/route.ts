import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole, type Session } from '@/lib/auth';
import { visibleProjectsFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// audit-wave-1 F-15: verify config thuộc caller's workspace (via project).
async function findVisibleConfig(session: Session, id: number) {
  const config = await prisma.telegramConfig.findUnique({ where: { id } });
  if (!config) return null;
  if (session.isSystem) return config;
  // Non-SYSTEM: projectId=null (global DEFAULT) only visible to SYSTEM.
  if (config.projectId == null) return null;
  const projFilter = await visibleProjectsFilter(session);
  const proj = await prisma.project.findFirst({
    where: { AND: [{ id: config.projectId }, projFilter] },
    select: { id: true },
  });
  return proj ? config : null;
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
  // Re-assigning projectId requires the new project also visible + SYSTEM for null.
  if (body.projectId !== undefined) {
    if (body.projectId == null) {
      if (!session.isSystem) return NextResponse.json({ ok: false, error: 'system-only-for-default' }, { status: 403 });
      data.projectId = null;
    } else {
      const projFilter = await visibleProjectsFilter(session);
      const proj = await prisma.project.findFirst({ where: { AND: [{ id: Number(body.projectId) }, projFilter] }, select: { id: true } });
      if (!proj) return NextResponse.json({ ok: false, error: 'project-not-visible' }, { status: 400 });
      data.projectId = Number(body.projectId);
    }
  }
  const updated = await prisma.telegramConfig.update({ where: { id: cfgId }, data });
  await audit(session, { action: 'TELEGRAM.UPDATE', target: 'telegram', targetId: updated.id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, config: updated });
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
