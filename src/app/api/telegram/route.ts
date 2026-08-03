import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, requireSystem, hasWsRole } from '@/lib/auth';
import { visibleProjectsFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// audit-wave-1 F-15: GET scope via visible projects (SSR page already does this).
// non-SYSTEM chỉ thấy config có projectId thuộc workspace mình.
export async function GET() {
  const session = await requireSession();
  if (session.isSystem) {
    const configs = await prisma.telegramConfig.findMany({ orderBy: { createdAt: 'asc' } });
    return NextResponse.json({ ok: true, items: configs });
  }
  const projFilter = await visibleProjectsFilter(session);
  const visibleProjects = await prisma.project.findMany({ where: projFilter, select: { id: true } });
  const visibleProjectIds = visibleProjects.map((p) => p.id);
  const configs = await prisma.telegramConfig.findMany({
    where: { projectId: { in: visibleProjectIds } },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json({ ok: true, items: configs });
}

// audit-wave-1 F-15: POST — projectId=null (DEFAULT/global) chỉ SYSTEM tạo được.
// Non-SYSTEM phải supply projectId thuộc caller's workspace.
export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { name, kind = 'DEFAULT', botToken, chatId, projectId, enabled } = body || {};
  if (!name || !botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  if (projectId == null) {
    // Global config = SYSTEM only.
    if (!session.isSystem) return NextResponse.json({ ok: false, error: 'system-only-for-default' }, { status: 403 });
  } else {
    // Verify projectId thuộc caller's workspace.
    const projFilter = await visibleProjectsFilter(session);
    const proj = await prisma.project.findFirst({ where: { AND: [{ id: Number(projectId) }, projFilter] }, select: { id: true } });
    if (!proj) return NextResponse.json({ ok: false, error: 'project-not-visible' }, { status: 400 });
  }
  const created = await prisma.telegramConfig.create({
    data: { name, kind, botToken, chatId, projectId: projectId ?? null, enabled: enabled !== false },
  });
  await audit(session, { action: 'TELEGRAM.CREATE', target: 'telegram', targetId: created.id, meta: { name, kind, chatId }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, config: created });
}
