import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';
import ProfileReviewClient from './ProfileReviewClient';

export const dynamic = 'force-dynamic';

export default async function ProfileReviewPage() {
  const session = await requireRole('MEDIA_BUYER');

  // P2.b.3 hotfix: scope LOW-confidence links by account.workspaceId.
  // GpmProfile itself is cross-workspace metadata (allProfiles unchanged).
  const accFilter = await visibleAccountsFilter(session);
  const links = await prisma.gpmProfileAccountLink.findMany({
    where: { AND: [{ confidence: 'LOW' }, { account: accFilter }] },
    include: {
      gpmProfile: { select: { id: true, profileName: true, gpmVersion: true } },
      account: { select: { id: true, cid: true, accountName: true, currency: true } },
    },
    orderBy: { lastSeenAt: 'desc' },
    take: 500,
  });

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
    if (!byCid.has(l.account.cid)) {
      byCid.set(l.account.cid, {
        cid: l.account.cid,
        accountName: l.account.accountName,
        currency: l.account.currency,
        candidates: [],
      });
    }
    byCid.get(l.account.cid)!.candidates.push({
      linkId: l.id,
      gpmProfileId: l.gpmProfile.id,
      profileName: l.gpmProfile.profileName,
      gpmVersion: l.gpmProfile.gpmVersion,
      confidence: l.confidence,
      lastSeenAt: l.lastSeenAt.toISOString(),
      timesSeen: l.timesSeen,
    });
  }

  const items = [...byCid.values()];

  // Also load all HIGH profiles so user can OVERRIDE any CID to a different profile
  const allProfiles = await prisma.gpmProfile.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { profileName: 'asc' },
    select: { id: true, profileName: true, gpmVersion: true },
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Xác nhận Profile GPM</h1>
      <p className="muted text-sm mb-6">
        CID được thấy trên nhiều profile khác nhau → cần anh chọn đúng profile chủ. Sau confirm, các link khác của cùng CID sẽ bị xoá.
      </p>
      <ProfileReviewClient items={items} allProfiles={allProfiles} />
    </div>
  );
}
