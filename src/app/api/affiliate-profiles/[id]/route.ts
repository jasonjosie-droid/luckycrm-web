// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// GET  /api/affiliate-profiles/[id] · scope via visibleProfilesFilter (D411)
// PATCH /api/affiliate-profiles/[id] · owner may edit; other visible viewers 403
//   Editable = same 20 fields as POST (fullName + optional 19). status changes
//   via /archive (soft) not here.
// profileCode + ownerUserId + workspaceId + status are NEVER PATCHable here.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EDITABLE_FIELDS = [
  'fullName',
  'firstName',
  'lastName',
  'mail',
  'paypalMail',
  'address1',
  'phone1',
  'address2',
  'phone2',
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'twitter',
  'linkedin',
  'companyName',
  'companyWebsite',
  'aboutMe',
  'howPromote',
  'whyJoin',
] as const;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      networkAccounts: {
        select: {
          id: true,
          networkKey: true,
          selfHostedOfferId: true,
          loginEmail: true,
          approvalStatus: true,
          payoutMethod: true,
          payoutDestination: true,
          registeredAt: true,
        },
      },
      participations: {
        select: {
          id: true,
          code: true,
          offer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
        },
      },
    },
  });
  if (!profile) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  return NextResponse.json({ ok: true, profile });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  const scope = await visibleProfilesFilter(session);
  const existing = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    select: { id: true, workspaceId: true, ownerUserId: true, profileCode: true, status: true },
  });
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (existing.status === 'ARCHIVED') {
    return NextResponse.json({ ok: false, error: 'archived' }, { status: 409 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  const data: Record<string, unknown> = {};
  for (const k of EDITABLE_FIELDS) {
    if ((body as Record<string, unknown>)[k] !== undefined) {
      const v = (body as Record<string, unknown>)[k];
      if (k === 'fullName') {
        const s = typeof v === 'string' ? v.trim() : '';
        if (!s || s.length > 255) {
          return NextResponse.json({ ok: false, error: 'invalid-fullName' }, { status: 400 });
        }
        data[k] = s;
      } else {
        data[k] = v == null ? null : String(v).slice(0, 2048);
      }
    }
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: 'no-change' }, { status: 400 });
  }
  try {
    const updated = await prisma.affiliateProfile.update({
      where: { id: profileId },
      data,
      include: { owner: { select: { id: true, name: true, email: true } } },
    });
    await audit(session, {
      action: 'AFFILIATE_PROFILE.UPDATE',
      target: 'affiliate-profile',
      targetId: profileId,
      meta: { changed: Object.keys(data), profileCode: updated.profileCode },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error).message) },
      { status: 400 },
    );
  }
}
