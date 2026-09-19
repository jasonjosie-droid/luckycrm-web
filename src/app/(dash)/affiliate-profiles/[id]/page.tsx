// K-AFFPROFILE-PAGES-V2 · kỳ 3 · β (w-app-b · 2026-09-15) · Canvas 1 Main restyle
// /affiliate-profiles/[id] — 5-tab master-data-detail via MasterDataDetailShell.
//
// Server component: fetches profile + stats + activity feed · scope-filtered via
// visibleProfilesFilter (D411). Tab body dispatch based on `?tab=`. Client
// interactions (edit form, handover, archive) live inside AffiliateProfileDetailClient.

import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { AffiliateProfileDetailClient } from './AffiliateProfileDetailClient';
import './../affiliate-profile-pages-v3.css';

export const dynamic = 'force-dynamic';

export default async function AffiliateProfileDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession();
  const { id } = await params;
  const sp = await searchParams;
  const profileId = Number(id);
  if (!Number.isFinite(profileId) || profileId <= 0) notFound();
  const scope = await visibleProfilesFilter(session);
  const profile = await prisma.affiliateProfile.findFirst({
    where: { AND: [{ id: profileId }, scope] },
    include: {
      owner: { select: { id: true, name: true, email: true, role: true } },
      networkAccounts: {
        select: {
          id: true,
          networkKey: true,
          selfHostedOfferId: true,
          selfHostedOffer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true, affiliateNetwork: true } },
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
          regStatus: true,
          registeredAt: true,
          offer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
          networkAccount: { select: { networkKey: true, selfHostedOfferId: true, selfHostedOffer: { select: { projectCode: true, affiliateNetwork: true } } } },
          refLinks: {
            where: { active: true },
            select: { id: true, code: true, currentViaCode: true, active: true },
            orderBy: { seq: 'asc' },
          },
        },
      },
    },
  });
  if (!profile) notFound();

  // Stats (same shape as /api/affiliate-profiles/[id] GET · inline compute to
  // avoid fetch round-trip on same-process server render).
  const partIds = profile.participations.map((p) => p.id);
  const [totalCommission, receivedSum, pendingSum, refLinksActive] = await Promise.all([
    partIds.length
      ? prisma.commissionEntry.aggregate({ where: { participationId: { in: partIds } }, _sum: { grossAmount: true } })
      : Promise.resolve({ _sum: { grossAmount: null } }),
    partIds.length
      ? prisma.commissionEntry.aggregate({ where: { participationId: { in: partIds }, soldAt: { not: null } }, _sum: { grossAmount: true } })
      : Promise.resolve({ _sum: { grossAmount: null } }),
    partIds.length
      ? prisma.commissionEntry.aggregate({ where: { participationId: { in: partIds }, soldAt: null }, _sum: { grossAmount: true } })
      : Promise.resolve({ _sum: { grossAmount: null } }),
    partIds.length
      ? prisma.refLink.count({ where: { participationId: { in: partIds }, active: true } })
      : Promise.resolve(0),
  ]);
  const stats = {
    totalCommission: Number(totalCommission._sum?.grossAmount ?? 0),
    commissionReceived: Number(receivedSum._sum?.grossAmount ?? 0),
    commissionPending: Number(pendingSum._sum?.grossAmount ?? 0),
    participationCount: profile.participations.length,
    accountsCount: profile.networkAccounts.length,
    refLinksActive,
  };

  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const activeTabId = normalizeTab(rawTab);
  const canManage = profile.ownerUserId === session.sub || session.role === 'FOUNDER' || session.role === 'SYSTEM';

  return (
    <AffiliateProfileDetailClient
      activeTabId={activeTabId}
      canManage={canManage}
      initial={{
        id: profile.id,
        workspaceId: profile.workspaceId,
        profileCode: profile.profileCode,
        fullName: profile.fullName,
        firstName: profile.firstName,
        lastName: profile.lastName,
        mail: profile.mail,
        paypalMail: profile.paypalMail,
        address1: profile.address1,
        phone1: profile.phone1,
        address2: profile.address2,
        phone2: profile.phone2,
        facebook: profile.facebook,
        instagram: profile.instagram,
        youtube: profile.youtube,
        tiktok: profile.tiktok,
        twitter: profile.twitter,
        linkedin: profile.linkedin,
        companyName: profile.companyName,
        companyWebsite: profile.companyWebsite,
        aboutMe: profile.aboutMe,
        howPromote: profile.howPromote,
        whyJoin: profile.whyJoin,
        status: profile.status,
        ownerUserId: profile.ownerUserId,
        owner: profile.owner,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt.toISOString(),
        networkAccounts: profile.networkAccounts.map((a) => ({
          ...a,
          registeredAt: a.registeredAt ? a.registeredAt.toISOString() : null,
        })),
        participations: profile.participations.map((p) => ({
          ...p,
          registeredAt: p.registeredAt ? p.registeredAt.toISOString() : null,
        })),
        stats,
      }}
    />
  );
}

function normalizeTab(v: string | undefined): 'overview' | 'details' | 'accounts' | 'participations' | 'history' {
  switch (v) {
    case 'details':
    case 'accounts':
    case 'participations':
    case 'history':
      return v;
    default:
      return 'overview';
  }
}
