import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole('ADMIN');
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['name', 'kind', 'botToken', 'chatId', 'enabled'] as const) {
    if (body[k] !== undefined) data[k] = body[k];
  }
  if (body.projectId !== undefined) data.projectId = body.projectId;
  const updated = await prisma.telegramConfig.update({ where: { id: Number(id) }, data });
  await audit(session, { action: 'TELEGRAM.UPDATE', target: 'telegram', targetId: updated.id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, config: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole('ADMIN');
  const { id } = await params;
  await prisma.telegramConfig.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'TELEGRAM.DELETE', target: 'telegram', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
