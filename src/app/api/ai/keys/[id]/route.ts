// N1 — DELETE personal AI key (soft-revoke).
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const keyId = Number(id);
  if (!Number.isFinite(keyId)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });

  const key = await prisma.aiKey.findUnique({ where: { id: keyId } });
  if (!key || key.ownerUserId !== session.sub) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  await prisma.aiKey.update({ where: { id: keyId }, data: { revokedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
