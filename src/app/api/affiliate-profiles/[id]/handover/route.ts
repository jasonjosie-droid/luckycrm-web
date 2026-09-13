// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2 · D410 handover downward only
// POST /api/affiliate-profiles/[id]/handover
// Body: { toUserId: number }
// Caller role must rank strictly higher than target role (Founder→Leader|Staff ·
// Leader→Staff · never upward/sideways · D410 GUARD).
// STAFF+ can call the endpoint, but the rank check rejects Staff→anyone.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { handoverProfile } from '@/lib/affiliate-profile/handover';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad-id' }, { status: 400 });
  }
  // Visibility check first — caller must be able to see the profile to hand it.
  const scope = await visibleProfilesFilter(session);
  const found = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    select: { id: true },
  });
  if (!found) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const body = await req.json().catch(() => null);
  const rawTarget = (body as { toUserId?: unknown } | null)?.toUserId;
  const targetUserId = typeof rawTarget === 'number' ? rawTarget : Number(rawTarget);
  if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
    return NextResponse.json({ ok: false, error: 'invalid-toUserId' }, { status: 400 });
  }
  const ip = ipFromRequest(req);
  const result = await prisma.$transaction(async (tx) => {
    return handoverProfile(tx as unknown as Parameters<typeof handoverProfile>[0], session, profileId, targetUserId, ip);
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, fromUserId: result.fromUserId, toUserId: result.toUserId });
}
