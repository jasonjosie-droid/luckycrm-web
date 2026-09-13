// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2 · D422 code · D421 stable id
// POST /api/participations/[id]/links — add a ref link under participation
//   Body: { viaCode?, fullUrl?, label? }
//   seq = max(existing seq) + 1 (NEVER re-used per D422).
//   Opens the initial RefLinkViaHistory row with the given viaCode.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole, requireSession } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';
import { composeRefLinkCode } from '@/lib/affiliate-profile/offer-code.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const participationId = Number(id);
  if (!Number.isFinite(participationId) || participationId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const participation = await prisma.offerProfileParticipation.findFirst({
    where: { AND: [{ id: participationId }, { profile: scope }] },
    select: { id: true, workspaceId: true, code: true },
  });
  if (!participation) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const viaCodeRaw = (body as { viaCode?: unknown }).viaCode;
  const viaCode = viaCodeRaw == null ? null : String(viaCodeRaw).slice(0, 255).trim() || null;
  const fullUrl = (body as { fullUrl?: unknown }).fullUrl == null ? null : String((body as { fullUrl?: unknown }).fullUrl).slice(0, 2048);
  const label = (body as { label?: unknown }).label == null ? null : String((body as { label?: unknown }).label).slice(0, 255);
  const ip = ipFromRequest(req);
  const created = await prisma.$transaction(async (tx) => {
    // Compute next seq — max over ALL links (active + inactive) so we NEVER reuse.
    const highest = await tx.refLink.findFirst({
      where: { participationId },
      select: { seq: true },
      orderBy: { seq: 'desc' },
    });
    const seq = (highest?.seq ?? 0) + 1;
    const code = composeRefLinkCode(participation.code, seq);
    const link = await tx.refLink.create({
      data: {
        workspaceId: participation.workspaceId,
        participationId,
        seq,
        code,
        currentViaCode: viaCode,
        fullUrl,
        label,
      },
    });
    if (viaCode) {
      await tx.refLinkViaHistory.create({
        data: {
          refLinkId: link.id,
          viaCode,
          changedByUserId: session.sub,
        },
      });
    }
    await audit(session, {
      action: 'REFLINK.CREATE',
      target: 'reflink',
      targetId: link.id,
      meta: { code, participationCode: participation.code, viaCode },
      ip,
    }, tx as unknown);
    return link;
  });
  return NextResponse.json({ ok: true, refLink: created }, { status: 201 });
}
