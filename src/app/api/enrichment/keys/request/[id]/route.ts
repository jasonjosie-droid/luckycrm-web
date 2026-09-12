// K-TRAFFIC-V2-β · D386 · enrichment key request lifecycle transitions.
// PATCH  → LEADER (with 'enrich-key-approve' capability) approves or rejects
// DELETE → STAFF requester cancels their own PENDING request
//
// D394 · capability gate — PATCH requires BOTH hasWsRole('LEADER') AND
// hasPermission(session, 'enrich-key-approve'). Leader mặc định KHÔNG có
// capability; Founder tick riêng qua PC v2.
//
// K-TRAFFIC-V2-HF-β · β-03 · FOUNDER bypass mirrors D394 seed intent (see sibling
// route.ts for full root-cause analysis · D183·D184 no-defaults-union invariant
// preserved because bypass is scoped to this capability + this route family).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole, hasWsRole } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions/server';
import { resolveEnrichmentKeyRequestAlert } from '@/lib/notifications/enrichment-key-request-alert';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const session = await requireSession();
  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });
  const canApprove = await hasWsRole(session, 'LEADER');
  if (!canApprove) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  // D394 · capability check — LEADER phải được Founder tick 'enrich-key-approve'.
  // K-TRAFFIC-V2-HF-β · β-03 · FOUNDER bypass mirrors D394 FOUNDER_DEFAULTS seed.
  const isFounderRole = await hasWsRole(session, 'FOUNDER');
  const grantedApprove = isFounderRole || await hasPermission(session, 'enrich-key-approve');
  if (!grantedApprove) {
    return NextResponse.json(
      { ok: false, error: 'forbidden-no-capability', hint: 'Chưa được Founder tick quyền duyệt Enrichment Provider Key.' },
      { status: 403 },
    );
  }

  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const action = String((body?.action ?? '') as string);
  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ ok: false, error: 'invalid-action' }, { status: 400 });
  }

  const request = await prisma.enrichmentProviderKeyRequest.findUnique({ where: { id } });
  if (!request || request.workspaceId !== wsId) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  if (request.status !== 'PENDING') {
    return NextResponse.json({ ok: false, error: 'not-pending', current: request.status }, { status: 409 });
  }

  if (action === 'reject') {
    const updated = await prisma.enrichmentProviderKeyRequest.update({
      where: { id },
      data: { status: 'REJECTED', respondedById: session.sub, respondedAt: new Date() },
    });
    resolveEnrichmentKeyRequestAlert(id, session.email).catch(() => {});
    return NextResponse.json({ ok: true, request: updated });
  }

  // approve: create EnrichmentProviderKeyGrant from responder's delegatable key for the provider.
  const key = await prisma.enrichmentProviderKey.findFirst({
    where: { ownerUserId: session.sub, provider: request.provider, scope: 'delegatable', revokedAt: null },
    orderBy: { createdAt: 'desc' },
  });
  if (!key) {
    return NextResponse.json({
      ok: false,
      error: 'no-delegatable-key',
      hint: `Bạn chưa có key ${request.provider} scope=delegatable — cài ở /settings/enrichment-providers trước khi duyệt.`,
    }, { status: 400 });
  }

  const [updated, grant] = await prisma.$transaction([
    prisma.enrichmentProviderKeyRequest.update({
      where: { id },
      data: { status: 'APPROVED', respondedById: session.sub, respondedAt: new Date() },
    }),
    prisma.enrichmentProviderKeyGrant.upsert({
      where: { granteeId_enrichmentProviderKeyId: { granteeId: request.requesterId, enrichmentProviderKeyId: key.id } },
      create: { granterId: session.sub, granteeId: request.requesterId, enrichmentProviderKeyId: key.id, enabled: true },
      update: { enabled: true, revokedAt: null },
    }),
  ]);
  resolveEnrichmentKeyRequestAlert(id, session.email).catch(() => {});
  return NextResponse.json({ ok: true, request: updated, grantId: grant.id });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const session = await requireSession();
  const { id: idStr } = await params;
  const id = Number(idStr);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });

  const request = await prisma.enrichmentProviderKeyRequest.findUnique({ where: { id } });
  if (!request || request.requesterId !== session.sub) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  if (request.status !== 'PENDING') {
    return NextResponse.json({ ok: false, error: 'not-pending', current: request.status }, { status: 409 });
  }
  const updated = await prisma.enrichmentProviderKeyRequest.update({
    where: { id },
    data: { status: 'CANCELLED' },
  });
  resolveEnrichmentKeyRequestAlert(id, session.email).catch(() => {});
  return NextResponse.json({ ok: true, request: updated });
}
