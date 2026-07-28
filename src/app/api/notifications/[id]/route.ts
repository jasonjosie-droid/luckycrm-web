import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  if (body.isRead !== undefined) data.isRead = !!body.isRead;
  const updated = await prisma.notification.updateMany({ where: { id: Number(id), userId: session.sub }, data });
  return NextResponse.json({ ok: true, count: updated.count });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  await prisma.notification.deleteMany({ where: { id: Number(id), userId: session.sub } });
  return NextResponse.json({ ok: true });
}
