// K-TRAFFIC-V2-β · D386 · STAFF request enrichment key grant workflow.
// GET   → list PENDING requests for current workspace (LEADER + capability inbox)
// POST  → STAFF-initiated PENDING insertion + Alert fire
//
// D394 · capability gate — GET + PATCH require BOTH hasWsRole('LEADER') AND
// hasPermission(session, 'enrich-key-approve'). Leader mặc định KHÔNG có
// capability; Founder tick riêng qua PC v2. Chặt hơn D361 (LEADER-approve-default).
//
// K-TRAFFIC-V2-HF-β · β-03 · FOUNDER bypass for enrich-key-approve. Root cause:
// permissions/server.ts:76-91 computeEffectivePermissions (§HF-GRANT-MODEL V1 ·
// D183·D184) reads ONLY Permission rows, no union with ROLE_DEFAULT_GRANTS. The
// D394 FOUNDER seed at defaults.ts:109 only applies on membership creation/reset,
// not backfilled to memberships that predate the K-TRAFFIC-V2-β landing (15fbf38
// on 12/09). FOUNDER role bypass here mirrors D394 semantic ("Founder mặc định có"),
// scoped to this capability + this route family. LEADER still runs the full
// Permission-rows check (D75 unchanged — an elevated Founder can still un-tick a LEADER).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole, hasWsRole } from '@/lib/auth';
import { hasPermission } from '@/lib/permissions/server';
import { ENRICHMENT_PROVIDERS } from '@/lib/enrichment/providers.mjs';
import type { EnrichmentProvider } from '@/lib/enrichment/providers.d.mts';
import { fireEnrichmentKeyRequestAlert } from '@/lib/notifications/enrichment-key-request-alert';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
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

  const rows = await prisma.enrichmentProviderKeyRequest.findMany({
    where: { workspaceId: wsId, status: 'PENDING' },
    include: {
      requester: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  // Mirror D368 SPEC clause 2 · pre-check per-provider whether the approver has
  // a delegatable personal key. Client disables Approve button when missing.
  const providersInInbox = Array.from(new Set(rows.map((r) => r.provider)));
  const approverKeys = providersInInbox.length === 0
    ? []
    : await prisma.enrichmentProviderKey.findMany({
        where: {
          ownerUserId: session.sub,
          scope: 'delegatable',
          revokedAt: null,
          provider: { in: providersInInbox },
        },
        select: { provider: true },
      });
  const approverHasKey: Record<string, boolean> = {};
  for (const provider of providersInInbox) approverHasKey[provider] = false;
  for (const k of approverKeys) approverHasKey[k.provider] = true;

  return NextResponse.json({
    ok: true,
    requests: rows.map((r) => ({
      id: r.id,
      requesterId: r.requesterId,
      requesterName: r.requester.name,
      requesterEmail: r.requester.email,
      provider: r.provider,
      status: r.status,
      createdAt: r.createdAt,
    })),
    approverHasKey,
  });
}

export async function POST(req: Request) {
  const session = await requireSession();

  // D394 · defense-in-depth (mirror D368) · the STAFF-request flow is meaningless
  // for roles that already can own personal keys — LEADER/FOUNDER/SYSTEM hitting
  // this endpoint is either the pre-D394 chicken-and-egg bug or a scripted caller
  // bypassing the client gate. Refuse with a hint pointing at the install path so
  // the client can render the same instruction the modal does.
  const canOwn = await hasWsRole(session, 'LEADER');
  if (canOwn) {
    return NextResponse.json(
      { ok: false, error: 'role-cannot-request', hint: 'LEADER/FOUNDER cài Personal Key tại /settings/enrichment-providers thay vì gửi yêu cầu.' },
      { status: 403 },
    );
  }

  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const providerRaw = String((body?.provider ?? '') as string).toLowerCase();
  if (!ENRICHMENT_PROVIDERS.includes(providerRaw as EnrichmentProvider)) {
    return NextResponse.json({ ok: false, error: 'invalid-provider' }, { status: 400 });
  }
  const provider = providerRaw as EnrichmentProvider;

  // Idempotent: return existing PENDING if any (partial unique index also protects at DB level).
  const existing = await prisma.enrichmentProviderKeyRequest.findFirst({
    where: { requesterId: session.sub, provider, status: 'PENDING' },
  });
  if (existing) {
    return NextResponse.json({ ok: true, request: existing, dedup: true });
  }

  const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { name: true } });

  try {
    const created = await prisma.enrichmentProviderKeyRequest.create({
      data: {
        requesterId: session.sub,
        workspaceId: wsId,
        provider,
        status: 'PENDING',
      },
    });

    // Fire alert (best-effort, non-blocking)
    fireEnrichmentKeyRequestAlert({
      requestId: created.id,
      requesterId: session.sub,
      requesterName: user?.name ?? session.email,
      workspaceId: wsId,
      provider,
    }).catch(() => {});

    return NextResponse.json({ ok: true, request: created });
  } catch (err) {
    // Race with partial unique index — re-read.
    const race = await prisma.enrichmentProviderKeyRequest.findFirst({
      where: { requesterId: session.sub, provider, status: 'PENDING' },
    });
    if (race) return NextResponse.json({ ok: true, request: race, dedup: true });
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
