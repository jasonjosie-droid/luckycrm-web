// N1 — Toggle enabled + revoke grant.
// PATCH: body { enabled: bool } → toggle.
// DELETE: soft-revoke.
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

async function loadGrant(id: number, granterId: number) {
  const grant = await prisma.aiKeyGrant.findUnique({ where: { id } });
  if (!grant || grant.granterId !== granterId) return null;
  return grant;
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const grantId = Number(id);
  if (!Number.isFinite(grantId)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const enabled = typeof body?.enabled === 'boolean' ? body.enabled : null;
  if (enabled === null) return NextResponse.json({ ok: false, error: 'enabled required' }, { status: 400 });

  const grant = await loadGrant(grantId, session.sub);
  if (!grant) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const updated = await prisma.aiKeyGrant.update({ where: { id: grantId }, data: { enabled } });
  return NextResponse.json({ ok: true, grant: updated });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const grantId = Number(id);
  if (!Number.isFinite(grantId)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });
  const grant = await loadGrant(grantId, session.sub);
  if (!grant) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.aiKeyGrant.update({ where: { id: grantId }, data: { revokedAt: new Date() } });
  return NextResponse.json({ ok: true });
}
