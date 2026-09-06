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
  });
}

export async function POST(req: Request) {
  const session = await requireSession();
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
