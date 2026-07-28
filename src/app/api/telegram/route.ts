import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  await requireRole('ADMIN');
  const configs = await prisma.telegramConfig.findMany({ orderBy: { createdAt: 'asc' } });
  return NextResponse.json({ ok: true, items: configs });
}

export async function POST(req: Request) {
  const session = await requireRole('ADMIN');
  const body = await req.json().catch(() => ({}));
  const { name, kind = 'DEFAULT', botToken, chatId, projectId, enabled } = body || {};
  if (!name || !botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  const created = await prisma.telegramConfig.create({
    data: { name, kind, botToken, chatId, projectId: projectId ?? null, enabled: enabled !== false },
  });
  await audit(session, { action: 'TELEGRAM.CREATE', target: 'telegram', targetId: created.id, meta: { name, kind, chatId }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, config: created });
}
