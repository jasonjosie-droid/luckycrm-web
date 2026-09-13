// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D411 · D410 · D412
// /affiliate-profiles/[id] — view + edit + handover + archive.
// Server-scoped via visibleProfilesFilter (D411 ladder · R-M1). Client component
// handles PATCH + handover + archive actions.

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { AffiliateProfileDetailClient } from './AffiliateProfileDetailClient';

export const dynamic = 'force-dynamic';

export default async function AffiliateProfileDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) notFound();
  const scope = await visibleProfilesFilter(session);
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      networkAccounts: {
        select: {
          id: true, networkKey: true, selfHostedOfferId: true, loginEmail: true,
          approvalStatus: true, payoutMethod: true, payoutDestination: true, registeredAt: true,
        },
      },
      participations: {
        select: {
          id: true, code: true,
          offer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
        },
      },
    },
  });
  if (!profile) notFound();

  return <AffiliateProfileDetailClient
    initial={{
      ...profile,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
      networkAccounts: profile.networkAccounts.map((a) => ({
        ...a,
        registeredAt: a.registeredAt ? a.registeredAt.toISOString() : null,
      })),
    }}
  />;
}
