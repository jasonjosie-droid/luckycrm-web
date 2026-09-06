// K-ADS-SCANNER-UX-EXTRACT · D361 · request lifecycle transitions.
// PATCH  → LEADER/FOUNDER approves or rejects
// DELETE → STAFF requester cancels their own PENDING request

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole, hasWsRole } from '@/lib/auth';
import { resolveAiKeyRequestAlert } from '@/lib/notifications/ai-key-request-alert';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const session = await requireSession();
  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });
  const canApprove = await hasWsRole(session, 'LEADER');
  if (!canApprove) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });

  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const action = String((body?.action ?? '') as string);
  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ ok: false, error: 'invalid-action' }, { status: 400 });
  }

  const request = await prisma.aiKeyRequest.findUnique({ where: { id } });
  if (!request || request.workspaceId !== wsId) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  if (request.status !== 'PENDING') {
    return NextResponse.json({ ok: false, error: 'not-pending', current: request.status }, { status: 409 });
  }

  if (action === 'reject') {
    const updated = await prisma.aiKeyRequest.update({
      where: { id },
      data: { status: 'REJECTED', respondedById: session.sub, respondedAt: new Date() },
    });
    resolveAiKeyRequestAlert(id, session.email).catch(() => {});
    return NextResponse.json({ ok: true, request: updated });
  }

  // approve: create AiKeyGrant from responder's delegatable key for the provider.
  const key = await prisma.aiKey.findFirst({
    where: { ownerUserId: session.sub, provider: request.provider, scope: 'delegatable', revokedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!key) {
    return NextResponse.json({
      ok: false,
      error: 'no-delegatable-key',
      hint: `Bạn chưa có key ${request.provider} scope=delegatable — cài ở /settings/ai-keys trước khi duyệt.`,
    }, { status: 400 });
  }

  const [updated, grant] = await prisma.$transaction([
    prisma.aiKeyRequest.update({
      where: { id },
      data: { status: 'APPROVED', respondedById: session.sub, respondedAt: new Date() },
    }),
    prisma.aiKeyGrant.upsert({
      where: { granteeId_aiKeyId: { granteeId: request.requesterId, aiKeyId: key.id } },
      create: { granterId: session.sub, granteeId: request.requesterId, aiKeyId: key.id, enabled: true },
      update: { enabled: true, revokedAt: null },
    }),
  ]);
  resolveAiKeyRequestAlert(id, session.email).catch(() => {});
  return NextResponse.json({ ok: true, request: updated, grantId: grant.id });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const session = await requireSession();
  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });

  const request = await prisma.aiKeyRequest.findUnique({ where: { id } });
  if (!request || request.requesterId !== session.sub) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  if (request.status !== 'PENDING') {
    return NextResponse.json({ ok: false, error: 'not-pending', current: request.status }, { status: 409 });
  }
  const updated = await prisma.aiKeyRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
  });
  resolveAiKeyRequestAlert(id, session.email).catch(() => {});
  return NextResponse.json({ ok: true, request: updated });
}
