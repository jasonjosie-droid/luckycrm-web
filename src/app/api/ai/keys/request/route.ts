// K-ADS-SCANNER-UX-EXTRACT · D361 · STAFF request grant workflow.
// GET   → list PENDING requests for current workspace (LEADER/FOUNDER inbox)
// POST  → STAFF-initiated PENDING insertion + Alert fire

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole, hasWsRole } from '@/lib/auth';
import type { AiProvider } from '@/lib/ai/providers';
import { PROVIDERS } from '@/lib/ai/providers';
import { fireAiKeyRequestAlert } from '@/lib/notifications/ai-key-request-alert';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await requireSession();
  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });
  const canApprove = await hasWsRole(session, 'LEADER');
  if (!canApprove) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });

  const rows = await prisma.aiKeyRequest.findMany({
    where: { workspaceId: wsId, status: 'PENDING' },
    include: {
      requester: { select: { id: true, name: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  // D368 SPEC clause 2 · pre-check per-provider whether the approver has a
  // delegatable personal key. The Approve PATCH already refuses with a hint
  // when the key is missing; surfacing the boolean here lets the client
  // disable the button up-front instead of alerting after the click.
  const providersInInbox = Array.from(new Set(rows.map((r) => r.provider)));
  const approverKeys = providersInInbox.length === 0
    ? []
    : await prisma.aiKey.findMany({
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

  // D368 · defense-in-depth · the STAFF-request flow is meaningless for
  // roles that already can own personal keys — LEADER/FOUNDER/SYSTEM hitting
  // this endpoint is either the pre-D368 chicken-and-egg bug or a scripted
  // caller bypassing the client gate. Refuse with a hint pointing at the
  // install path so the client can render the same instruction the modal does.
  const canOwn = await hasWsRole(session, 'LEADER');
  if (canOwn) {
    return NextResponse.json(
      { ok: false, error: 'role-cannot-request', hint: 'LEADER/FOUNDER cài Personal Key tại /settings/ai-keys thay vì gửi yêu cầu.' },
      { status: 403 },
    );
  }

  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const providerRaw = String((body?.provider ?? '') as string).toLowerCase();
  if (!PROVIDERS.includes(providerRaw as AiProvider)) {
    return NextResponse.json({ ok: false, error: 'invalid-provider' }, { status: 400 });
  }
  const provider = providerRaw as AiProvider;

  // Idempotent: return existing PENDING if any (partial unique index also protects at DB level).
  const existing = await prisma.aiKeyRequest.findFirst({
    where: { requesterId: session.sub, provider, status: 'PENDING' },
  });
  if (existing) {
    return NextResponse.json({ ok: true, request: existing, dedup: true });
  }

  const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { name: true } });

  try {
    const created = await prisma.aiKeyRequest.create({
      data: {
        requesterId: session.sub,
        workspaceId: wsId,
        provider,
        status: 'PENDING',
      },
    });

    // Fire alert (best-effort, non-blocking)
    fireAiKeyRequestAlert({
      requestId: created.id,
      requesterId: session.sub,
      requesterName: user?.name ?? session.email,
      workspaceId: wsId,
      provider,
    }).catch(() => {});

    return NextResponse.json({ ok: true, request: created });
  } catch (err) {
    // Race with partial unique index — re-read.
    const race = await prisma.aiKeyRequest.findFirst({
      where: { requesterId: session.sub, provider, status: 'PENDING' },
    });
    if (race) return NextResponse.json({ ok: true, request: race, dedup: true });
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
