// K-MONEY-GRAIN β · 2026-09-20 · HF-Bug3 · D437 offer code generator door.
// Mints a projectCode for an offer that has none yet, using the shared
// resolveOfferCode ladder (4→8 char widen · SYSTEM-wide OfferDomainPrefix
// registry per D418). LEADER+ only (D437 — offer code is an ownership tool).
// One $transaction covers registry lookup + optional registry insert + offer
// update, mirroring the precedent at src/app/api/offers/route.ts:99-110.

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { resolveOfferCode } from '@/lib/affiliate-profile/offer-code.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;

  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }

  // Workspace scope — SYSTEM (isSystem, view=all) sees every workspace; a
  // LEADER's scopeWorkspaceId returns a positive id (or -1 if no membership,
  // in which case the findFirst below returns null and we surface 404).
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause: Record<string, unknown> = ws === undefined
    ? {}
    : { workspaceId: ws === -1 ? -1 : ws };

  const existing = await prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: { id: true, projectCode: true, landingDomain: true, workspaceId: true },
  });
  if (!existing) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  if (existing.projectCode != null) {
    return NextResponse.json(
      { ok: false, error: 'already-generated', current: existing.projectCode },
      { status: 400 },
    );
  }
  if (!existing.landingDomain || existing.landingDomain.trim() === '') {
    return NextResponse.json(
      { ok: false, error: 'landing-domain-empty' },
      { status: 400 },
    );
  }

  const rootDomain = existing.landingDomain.trim().toLowerCase();

  let generated: { code: string; widened: boolean; length: number };
  try {
    generated = await prisma.$transaction(async (tx) => {
      const existingRows = await tx.offerDomainPrefix.findMany({
        select: { rootDomain: true, code: true },
      });
      const { code, isNew } = resolveOfferCode({ rootDomain, existing: existingRows });
      if (isNew) {
        await tx.offerDomainPrefix.create({ data: { rootDomain, code } });
      }
      await tx.affiliateOffer.update({
        where: { id: offerId },
        data: { projectCode: code },
      });
      return { code, widened: code.length > 4, length: code.length };
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'offer-code-gen-failed',
        message: String((err as Error).message),
      },
      { status: 500 },
    );
  }

  await audit(session, {
    action: 'OFFER.CODE_GENERATED',
    target: 'offer',
    targetId: offerId,
    meta: {
      before: { projectCode: null },
      after: {
        projectCode: generated.code,
        widened: generated.widened,
        length: generated.length,
      },
      rootDomain,
    },
    ip: ipFromRequest(req),
  });

  return NextResponse.json({
    ok: true,
    code: generated.code,
    widened: generated.widened,
    length: generated.length,
  });
}
