import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { isCidVisible } from '@/lib/access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/gpm-profiles/:id/confirm
// Body: { linkId: number }
// - Set the chosen link to confidence=HIGH + confirmedAt/By
// - Delete OTHER links for the same CID (user confirmed this is THE profile)
// - Update GoogleAdsAccount.primaryGpmProfileId
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  const params = await ctx.params;
  const gpmProfileId = Number(params.id);
  if (!Number.isFinite(gpmProfileId)) {
    return NextResponse.json({ ok: false, error: 'bad-profile-id' }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  const linkId = Number(body?.linkId);
  if (!Number.isFinite(linkId)) {
    return NextResponse.json({ ok: false, error: 'missing-linkId' }, { status: 400 });
  }

  const link = await prisma.gpmProfileAccountLink.findUnique({
    where: { id: linkId },
    include: { account: { select: { id: true, cid: true } } },
  });
  if (!link || link.gpmProfileId !== gpmProfileId) {
    return NextResponse.json({ ok: false, error: 'link-not-found' }, { status: 404 });
  }
  // audit-wave-1 F-12: verify CID visible to caller before mutating primaryGpmProfileId.
  if (!await isCidVisible(s, link.account.cid)) {
    return NextResponse.json({ ok: false, error: 'link-not-found' }, { status: 404 });
  }

  // Confirm chosen link + delete other conflicting links for same CID
  await prisma.$transaction([
    prisma.gpmProfileAccountLink.update({
      where: { id: linkId },
      data: {
        confidence: 'HIGH',
        confirmedAt: new Date(),
        confirmedById: s.sub,
      },
    }),
    prisma.gpmProfileAccountLink.deleteMany({
      where: {
        googleAdsAccountId: link.account.id,
        NOT: { id: linkId },
      },
    }),
    prisma.googleAdsAccount.update({
      where: { id: link.account.id },
      data: { primaryGpmProfileId: gpmProfileId },
    }),
  ]);

  return NextResponse.json({ ok: true, cid: link.account.cid, gpmProfileId });
}
