// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// GET  /api/offers/[id]/participations · list participations of an offer + refLinks
// POST /api/offers/[id]/participations · create participation (D401 · D419 code)
//   Body: { profileId, networkAccountId? | selfHosted:true }
//   selfHosted:true → auto-create AffiliateNetworkAccount row with
//     networkKey = offer.affiliateNetwork ?? 'self-hosted' + selfHostedOfferId=offer.id (D426).
//   networkAccountId → verify it belongs to the same profile.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';
import { composeParticipationCode } from '@/lib/affiliate-profile/offer-code.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function findVisibleOffer(session: Awaited<ReturnType<typeof requireSession>>, offerId: number) {
  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause = ws === undefined ? {} : { workspaceId: ws === -1 ? -1 : ws };
  return prisma.affiliateOffer.findFirst({
    where: { AND: [{ id: offerId }, wsClause] },
    select: { id: true, workspaceId: true, projectCode: true, affiliateNetwork: true, landingDomain: true },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const offer = await findVisibleOffer(session, offerId);
  if (!offer) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const participations = await prisma.offerProfileParticipation.findMany({
    where: { offerId },
    take: 200,
    orderBy: [{ createdAt: 'desc' }],
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true, ownerUserId: true, owner: { select: { name: true } } } },
      networkAccount: { select: { id: true, networkKey: true, loginEmail: true, approvalStatus: true, selfHostedOfferId: true } },
      refLinks: {
        where: { active: true },
        select: { id: true, code: true, seq: true, currentViaCode: true, fullUrl: true, label: true, active: true },
        orderBy: { seq: 'asc' },
      },
    },
  });
  return NextResponse.json({ ok: true, count: participations.length, items: participations });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const offerId = Number(id);
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const offer = await findVisibleOffer(session, offerId);
  if (!offer) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (offer.workspaceId == null) {
    return NextResponse.json({ ok: false, error: 'offer-workspace-missing' }, { status: 409 });
  }
  if (!offer.projectCode) {
    return NextResponse.json({ ok: false, error: 'offer-code-missing' }, { status: 409 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const profileId = Number((body as { profileId?: unknown }).profileId);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'invalid-profileId' }, { status: 400 });
  }
  const profileScope = await visibleProfilesFilter(session);
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, profileScope] },
    select: { id: true, workspaceId: true, profileCode: true, status: true },
  });
  if (!profile) return NextResponse.json({ ok: false, error: 'profile-not-visible' }, { status: 403 });
  if (profile.status === 'ARCHIVED') {
    return NextResponse.json({ ok: false, error: 'profile-archived' }, { status: 409 });
  }
  if (profile.workspaceId !== offer.workspaceId) {
    // Both must be in the same workspace — profiles cross workspaces requires
    // a handover first (out of scope M1).
    return NextResponse.json({ ok: false, error: 'workspace-mismatch' }, { status: 409 });
  }
  const selfHosted = Boolean((body as { selfHosted?: unknown }).selfHosted);
  const rawAccountId = (body as { networkAccountId?: unknown }).networkAccountId;
  const providedAccountId = rawAccountId == null ? null : Number(rawAccountId);
  if (!selfHosted && (!Number.isFinite(providedAccountId) || (providedAccountId ?? 0) <= 0)) {
    return NextResponse.json(
      { ok: false, error: 'need-networkAccountId-or-selfHosted' },
      { status: 400 },
    );
  }
  const code = composeParticipationCode(offer.projectCode, profile.profileCode);
  const ip = ipFromRequest(req);
  try {
    const created = await prisma.$transaction(async (tx) => {
      let networkAccountId = providedAccountId;
      if (selfHosted) {
        const networkKey = (offer.affiliateNetwork && offer.affiliateNetwork.trim())
          ? offer.affiliateNetwork.trim()
          : 'self-hosted';
        // D426 · 1-1 row per participation for self-hosted programs.
        // (profileId, networkKey, selfHostedOfferId=offer.id) — unique.
        const existingSelfHosted = await tx.affiliateNetworkAccount.findFirst({
          where: { profileId, networkKey, selfHostedOfferId: offer.id },
          select: { id: true },
        });
        if (existingSelfHosted) {
          networkAccountId = existingSelfHosted.id;
        } else {
          const acc = await tx.affiliateNetworkAccount.create({
            data: {
              workspaceId: offer.workspaceId!,
              profileId,
              networkKey,
              selfHostedOfferId: offer.id,
            },
            select: { id: true },
          });
          networkAccountId = acc.id;
        }
      } else {
        // Marketplace: verify the account belongs to this profile.
        const acc = await tx.affiliateNetworkAccount.findFirst({
          where: { id: providedAccountId!, profileId },
          select: { id: true },
        });
        if (!acc) throw new Error('network-account-not-of-profile');
        networkAccountId = acc.id;
      }
      const participation = await tx.offerProfileParticipation.create({
        data: {
          workspaceId: offer.workspaceId!,
          offerId,
          profileId,
          networkAccountId: networkAccountId!,
          code,
          regStatus: (body as { regStatus?: unknown }).regStatus === undefined
            ? null
            : String((body as { regStatus?: unknown }).regStatus || '').slice(0, 16) || null,
        },
        include: {
          profile: { select: { id: true, profileCode: true, fullName: true } },
          networkAccount: { select: { id: true, networkKey: true, selfHostedOfferId: true } },
        },
      });
      await emitStructuredAudit(session, {
        action: 'PARTICIPATION.CREATE',
        target: 'participation',
        targetId: participation.id,
        meta: {
          kind: 'PARTICIPATION',
          after: {
            code,
            offerId,
            profileId,
            networkAccountId,
            regStatus: participation.regStatus,
          },
          extras: {
            code,
            offerCode: offer.projectCode,
            profileCode: profile.profileCode,
            selfHosted,
            networkAccountId,
          },
        },
        ip,
      }, tx as unknown);
      return participation;
    });
    return NextResponse.json({ ok: true, participation: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 400 },
    );
  }
}
