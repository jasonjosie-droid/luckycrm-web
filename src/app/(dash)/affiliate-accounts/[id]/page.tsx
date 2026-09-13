// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D423 · D420 · D426 · D104
// /affiliate-accounts/[id] — edit + FOUNDER+ reveal-password.
// Server-side visibility via visibleProfilesFilter → profile.

import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireSession, hasWsRole } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { AffiliateAccountDetailClient } from './AffiliateAccountDetailClient';

export const dynamic = 'force-dynamic';

export default async function AffiliateAccountDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const accountId = Number(id);
  if (!Number.isFinite(accountId) || accountId <= 0) notFound();
  const scope = await visibleProfilesFilter(session);
  const account = await prisma.affiliateNetworkAccount.findFirst({
    where: { AND: [{ id: accountId }, { profile: scope }] },
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true } },
      selfHostedOffer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
    },
  });
  if (!account) notFound();
  const canReveal = await hasWsRole(session, 'FOUNDER');

  return (
    <AffiliateAccountDetailClient
      canReveal={canReveal}
      initial={{
        id: account.id,
        networkKey: account.networkKey,
        selfHostedOfferId: account.selfHostedOfferId,
        loginEmail: account.loginEmail,
        payoutMethod: account.payoutMethod,
        payoutDestination: account.payoutDestination,
        approvalStatus: account.approvalStatus,
        note: account.note,
        registeredAt: account.registeredAt ? account.registeredAt.toISOString() : null,
        hasPassword: !!account.passwordEnc,
        profile: account.profile,
        selfHostedOffer: account.selfHostedOffer,
      }}
    />
  );
}
