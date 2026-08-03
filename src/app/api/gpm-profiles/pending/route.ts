import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  // audit-wave-1 F-12: scope by visible accounts (link.account.workspaceId).
  const accFilter = await visibleAccountsFilter(s);
  // LOW-confidence links = candidate CID có ≥2 profile khác nhau bind → user confirm.
  const links = await prisma.gpmProfileAccountLink.findMany({
    where: { confidence: 'LOW', account: accFilter },
    include: {
      gpmProfile: { select: { id: true, profileName: true, gpmVersion: true } },
      account: { select: { id: true, cid: true, accountName: true, currency: true } },
    },
    orderBy: { lastSeenAt: 'desc' },
    take: 200,
  });

  // Group by CID để UI hiển thị "CID này đang có N profile candidates".
  const byCid = new Map<
    string,
    {
      cid: string;
      accountName: string | null;
      currency: string | null;
      candidates: Array<{
        linkId: number;
        gpmProfileId: number;
        profileName: string;
        gpmVersion: string;
        confidence: string;
        lastSeenAt: string;
        timesSeen: number;
      }>;
    }
  >();
  for (const l of links) {
    const key = l.account.cid;
    if (!byCid.has(key)) {
      byCid.set(key, {
        cid: l.account.cid,
        accountName: l.account.accountName,
        currency: l.account.currency,
        candidates: [],
      });
    }
    byCid.get(key)!.candidates.push({
      linkId: l.id,
      gpmProfileId: l.gpmProfile.id,
      profileName: l.gpmProfile.profileName,
      gpmVersion: l.gpmProfile.gpmVersion,
      confidence: l.confidence,
      lastSeenAt: l.lastSeenAt.toISOString(),
      timesSeen: l.timesSeen,
    });
  }

  return NextResponse.json({
    ok: true,
    total: byCid.size,
    items: [...byCid.values()],
  });
}
