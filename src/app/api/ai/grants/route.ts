// N1 AI Key Governance — CRUD for AiKeyGrant.
// GET: list grants I've issued (as granter).
// POST: create a grant — I own the key, grantee is a user I manage.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole } from '@/lib/auth';
import { canGrantAiKey } from '@/lib/ai/key-resolver';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  const grants = await prisma.aiKeyGrant.findMany({
    where: { granterId: session.sub, revokedAt: null },
    include: {
      grantee: { select: { id: true, name: true, email: true, role: true } },
      aiKey: { select: { id: true, provider: true, label: true, revokedAt: true } },
    },
    orderBy: { grantedAt: 'desc' },
  });
  return NextResponse.json({ ok: true, grants });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!canGrantAiKey((await getEffectiveRole(session)).wsRole ?? '')) {
    return NextResponse.json({ ok: false, error: 'Role không được phép cấp AI key.' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const aiKeyId = Number(body?.aiKeyId);
  const granteeId = Number(body?.granteeId);
  if (!Number.isFinite(aiKeyId) || !Number.isFinite(granteeId)) {
    return NextResponse.json({ ok: false, error: 'aiKeyId + granteeId required' }, { status: 400 });
  }
  if (granteeId === session.sub) {
    return NextResponse.json({ ok: false, error: 'cannot-grant-to-self' }, { status: 400 });
  }

  const key = await prisma.aiKey.findUnique({ where: { id: aiKeyId } });
  if (!key || key.ownerUserId !== session.sub || key.revokedAt || key.scope !== 'delegatable') {
    return NextResponse.json({ ok: false, error: 'invalid-key (must own + not-revoked + delegatable scope)' }, { status: 400 });
  }
  const grantee = await prisma.user.findUnique({ where: { id: granteeId }, select: { id: true, isMastermind: true } });
  if (!grantee || grantee.isMastermind) {
    return NextResponse.json({ ok: false, error: 'invalid-grantee (MASTERMIND không nhận cấp)' }, { status: 400 });
  }

  const grant = await prisma.aiKeyGrant.upsert({
    where: { granteeId_aiKeyId: { granteeId, aiKeyId } },
    create: { granterId: session.sub, granteeId, aiKeyId, enabled: true },
    update: { enabled: true, revokedAt: null },
  });
  return NextResponse.json({ ok: true, grant });
}
