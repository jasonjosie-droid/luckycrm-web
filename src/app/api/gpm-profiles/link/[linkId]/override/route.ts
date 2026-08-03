import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { isCidVisible } from '@/lib/access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/gpm-profiles/link/:linkId/override
// Body: { newGpmProfileId: number }
// - Reassigns CID → newGpmProfileId (creates new link, deletes old links)
// - Marks new link as HIGH + confirmedAt
export async function POST(req: Request, ctx: { params: Promise<{ linkId: string }> }) {
  const s = await checkApiRole('MANAGER');
  if (s instanceof Response) return s;

  const params = await ctx.params;
  const linkId = Number(params.linkId);
  if (!Number.isFinite(linkId)) {
    return NextResponse.json({ ok: false, error: 'bad-link-id' }, { status: 400 });
  }
  const body = await req.json().catch(() => ({}));
  const newGpmProfileId = Number(body?.newGpmProfileId);
  if (!Number.isFinite(newGpmProfileId)) {
    return NextResponse.json({ ok: false, error: 'missing-newGpmProfileId' }, { status: 400 });
  }

  const link = await prisma.gpmProfileAccountLink.findUnique({
    where: { id: linkId },
    include: { account: { select: { id: true, cid: true } } },
  });
  if (!link) return NextResponse.json({ ok: false, error: 'link-not-found' }, { status: 404 });
  // audit-wave-1 F-12: verify CID visible to caller.
  if (!await isCidVisible(s, link.account.cid)) {
    return NextResponse.json({ ok: false, error: 'link-not-found' }, { status: 404 });
  }

  const newProfile = await prisma.gpmProfile.findUnique({ where: { id: newGpmProfileId } });
  if (!newProfile) return NextResponse.json({ ok: false, error: 'new-profile-not-found' }, { status: 404 });

  await prisma.$transaction([
    prisma.gpmProfileAccountLink.deleteMany({
      where: { googleAdsAccountId: link.account.id },
    }),
    prisma.gpmProfileAccountLink.create({
      data: {
        gpmProfileId: newGpmProfileId,
        googleAdsAccountId: link.account.id,
        confidence: 'HIGH',
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
        timesSeen: 1,
        confirmedAt: new Date(),
        confirmedById: s.sub,
      },
    }),
    prisma.googleAdsAccount.update({
      where: { id: link.account.id },
      data: { primaryGpmProfileId: newGpmProfileId },
    }),
  ]);

  return NextResponse.json({ ok: true, cid: link.account.cid, newGpmProfileId });
}
