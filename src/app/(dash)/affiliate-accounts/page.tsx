// K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15 · D441 tablist by Network
// /affiliate-accounts — SSR fetch + client-side tablist active-tab body table.
// Self-hosted rows regroup under real Network via resolveNetworkName (D441
// GUARD: never key a tablist off literal 'self-hosted' placeholder).

import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { visibleProfilesFilter } from '@/lib/access';
import { groupAccountsByResolvedNetwork } from '@/lib/affiliate-account/network-resolver.mjs';
import { AffiliateAccountsListClient } from './AffiliateAccountsListClient';
import './affiliate-accounts-v3.css';

export const dynamic = 'force-dynamic';

export default async function AffiliateAccountsPage() {
  const session = await requireSession();
  const scope = await visibleProfilesFilter(session);
  const accountsRaw = await prisma.affiliateNetworkAccount.findMany({
    where: { profile: scope },
    take: 500,
    orderBy: [{ id: 'desc' }],
    include: {
      profile: { select: { id: true, profileCode: true, fullName: true } },
      selfHostedOffer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true, affiliateNetwork: true } },
      _count: { select: { participations: true } },
    },
  });

  // Serialize dates + counts for the client boundary.
  const accounts = accountsRaw.map((a) => ({
    id: a.id,
    networkKey: a.networkKey,
    selfHostedOfferId: a.selfHostedOfferId,
    loginEmail: a.loginEmail,
    payoutMethod: a.payoutMethod,
    payoutDestination: a.payoutDestination,
    approvalStatus: a.approvalStatus,
    registeredAt: a.registeredAt ? a.registeredAt.toISOString() : null,
    hasPassword: !!a.passwordEnc,
    profile: a.profile,
    selfHostedOffer: a.selfHostedOffer,
    participationsCount: a._count?.participations ?? 0,
  }));

  // Group by resolved network name (usage-desc · alpha tiebreak · Q-AAP-03 phán).
  // Empty tabs are naturally absent — `groupAccountsByResolvedNetwork` only
  // emits groups that have ≥ 1 account (D441 GUARD).
  const groups = groupAccountsByResolvedNetwork(accounts);
  const networks = groups
    .map((g) => ({
      key: g.networkKey,
      displayName: g.displayName,
      count: g.accounts.length,
      hueSlug: g.hueSlug,
      iconInitials: g.iconInitials,
    }))
    .sort((a, b) => b.count - a.count || a.displayName.localeCompare(b.displayName));

  const rowsByNetwork: Record<string, typeof accounts> = {};
  for (const g of groups) rowsByNetwork[g.networkKey] = g.accounts as typeof accounts;

  return (
    <AffiliateAccountsListClient
      networks={networks}
      rowsByNetwork={rowsByNetwork}
      totalAccounts={accounts.length}
    />
  );
}
