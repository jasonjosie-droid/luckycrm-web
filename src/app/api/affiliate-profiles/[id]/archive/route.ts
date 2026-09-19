// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2 · D412 archive · D399 lifecycle
// POST /api/affiliate-profiles/[id]/archive → status: 'ARCHIVED'
// Owner or any visible viewer with STAFF+ role may archive (D411 scope).
// Archive is soft (no delete): row remains for audit / historical join.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleProfilesFilter } from '@/lib/access';
import { ipFromRequest } from '@/lib/audit';
import { emitStructuredAudit } from '@/lib/audit/structured-meta.mjs';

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
  const scope = await visibleProfilesFilter(session);
  const existing = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    select: { id: true, profileCode: true, status: true },
  });
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (existing.status === 'ARCHIVED') {
    return NextResponse.json({ ok: false, error: 'already-archived' }, { status: 409 });
  }
  await prisma.affiliateProfile.update({
    where: { id: profileId },
    data: { status: 'ARCHIVED' },
  });
  await emitStructuredAudit(session, {
    action: 'AFFILIATE_PROFILE.ARCHIVE',
    target: 'affiliate-profile',
    targetId: profileId,
    meta: {
      kind: 'PROFILE',
      delta: [{ field: 'status', before: existing.status, after: 'ARCHIVED' }],
      extras: { profileCode: existing.profileCode },
    },
    ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true });
}
