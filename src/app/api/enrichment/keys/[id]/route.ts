// K-TRAFFIC-V2-β · D386 · DELETE personal enrichment key (soft-revoke).
// PATCH rename label (β extends template — AiKey has DELETE only).
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const keyId = Number(id);
  if (!Number.isFinite(keyId)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });

  const key = await prisma.enrichmentProviderKey.findUnique({ where: { id: keyId } });
  if (!key || key.ownerUserId !== session.sub) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  await prisma.enrichmentProviderKey.update({ where: { id: keyId }, data: { revokedAt: new Date() } });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const keyId = Number(id);
  if (!Number.isFinite(keyId)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const label = typeof body?.label === 'string' ? body.label.trim() : '';
  if (!label) return NextResponse.json({ ok: false, error: 'label required' }, { status: 400 });
  const key = await prisma.enrichmentProviderKey.findUnique({ where: { id: keyId } });
  if (!key || key.ownerUserId !== session.sub) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  const updated = await prisma.enrichmentProviderKey.update({ where: { id: keyId }, data: { label: label.slice(0, 80) } });
  return NextResponse.json({ ok: true, id: updated.id, label: updated.label });
}
