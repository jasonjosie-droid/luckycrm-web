import 'server-only';

// K-AOD-γ · 2026-09-14 · w-aod-g · D398 · D399 · D403 · D411 · D420 · D426 · D275
// Inherits K-TRAFFIC-V2-γ embed (D148 THỪA KẾ · D387 sole enrichment component) —
// restyled in place per γ scope, not re-created. Server component: fetch dropdown
// taxonomies + participations of the offer, then render <ProfileForm> (client) +
// <DomainEnrichmentPanelServer>.
//
// Post-M2 shape (2026-09-13 · Master 2 · D420/D426/R-M4):
//   AffiliateOffer.regEmail/kycName/walletType/walletAddress/registeredAt +
//   regPasswordEnc + ppcStatus DROPPED. Account fields now live on
//   AffiliateNetworkAccount (D104 single home). ProfileTab reads participations
//   directly via Prisma (server-cửa hai cửa D275) instead of using the sibling
//   HTTP door — same include as GET /api/offers/[id]/participations.

import type { Prisma } from '@prisma/client';
import { OFFER_SELECT_FULL } from '@/lib/offers/list';
import { prisma } from '@/lib/db';
import { hasWsRole, type Session } from '@/lib/auth';
import { ProfileForm, type TaxonomyMap, type OfferProfileInitial, type ParticipationRow } from './ProfileForm';
import { DomainEnrichmentPanelServer } from '@/components/enrichment/panel.server';

type OfferShape = Prisma.AffiliateOfferGetPayload<{ select: typeof OFFER_SELECT_FULL }>;

export type ProfileTabProps = {
  offer: OfferShape;
  showMoney: boolean;
  session: Session;
};

// 9 dropdown kind (V2 minus PPC_STATUS + CRITERIA · dropped D434) + 2 tier kind (V5).
// K-AOD-γ · Q-AOD-12 a-FULL: PPC_STATUS + CRITERIA folded into M2 drop · γ
// stops fetching them. K7a-v2 taxonomy guard already flipped to reject them.
const DROPDOWN_KINDS = [
  'STAGE', 'NICHE_MAJOR', 'NICHE_MINOR', 'COMMISSION_TYPE',
  'PAY_TERM', 'NETWORK', 'WALLET_TYPE',
  'MIN_PAY_TIER', 'TRAFFIC_TIER',
] as const;

export async function ProfileTab({ offer, showMoney, session }: ProfileTabProps) {
  // FOUNDER+ sees password reveal · gate at server, never CSS (D51).
  const canSeeSecret = await hasWsRole(session, 'FOUNDER');
  // LEADER+ may create/handover profiles + edit account fields (D411 · D410).
  const canManage = await hasWsRole(session, 'LEADER');

  // Fetch dropdown taxonomies + participations in parallel.
  const [taxonomyRows, participations] = await Promise.all([
    prisma.taxonomy.findMany({
      where: { workspaceId: null, active: true, kind: { in: [...DROPDOWN_KINDS] } },
      orderBy: [{ kind: 'asc' }, { order: 'asc' }],
      select: { kind: true, value: true, parentValue: true },
    }),
    // Same include shape as GET /api/offers/[id]/participations · direct
    // Prisma read from server component (D275 hai cửa · no HTTP round-trip).
    prisma.offerProfileParticipation.findMany({
      where: { offerId: offer.id },
      take: 200,
      orderBy: [{ createdAt: 'desc' }],
      include: {
        profile: { select: { id: true, profileCode: true, fullName: true, ownerUserId: true, owner: { select: { id: true, name: true } } } },
        networkAccount: {
          select: {
            id: true, networkKey: true, loginEmail: true, payoutMethod: true,
            payoutDestination: true, registeredAt: true, approvalStatus: true,
            selfHostedOfferId: true, passwordEnc: true,
          },
        },
        refLinks: {
          where: { active: true },
          select: { id: true, code: true, seq: true, currentViaCode: true, fullUrl: true, label: true, active: true },
          orderBy: { seq: 'asc' },
        },
      },
    }),
  ]);

  const taxonomies: TaxonomyMap = {};
  for (const r of taxonomyRows) {
    if (!taxonomies[r.kind]) taxonomies[r.kind] = [];
    taxonomies[r.kind].push({ value: r.value, parentValue: r.parentValue });
  }

  const dateStr = (v: unknown): string | null => {
    if (v == null) return null;
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v).slice(0, 10);
  };
  const decStr = (v: unknown): string | null => (v == null ? null : String(v));

  const initial: OfferProfileInitial = {
    id: offer.id,
    landingDomain: offer.landingDomain,
    offerName: offer.offerName,
    projectCode: offer.projectCode,
    stage: offer.stage,
    regStatus: offer.regStatus,
    nicheMajor: offer.nicheMajor,
    niche: offer.niche,
    affiliateNetwork: offer.affiliateNetwork,
    commissionPct: decStr(offer.commissionPct),
    payoutModel: offer.payoutModel,
    minPay: decStr(offer.minPay),
    payoutTerms: offer.payoutTerms,
    trafficMonthly: offer.trafficMonthly,
    startedAt: dateStr(offer.startedAt),
    stoppedAt: dateStr(offer.stoppedAt),
    supportEmail: offer.supportEmail,
    rating: offer.rating,
  };

  // Shape participations for client — masked password (bool only, not ciphertext).
  const rows: ParticipationRow[] = participations.map((p) => ({
    id: p.id,
    code: p.code,
    regStatus: p.regStatus,
    profile: {
      id: p.profile.id,
      profileCode: p.profile.profileCode,
      fullName: p.profile.fullName,
      ownerUserId: p.profile.ownerUserId,
      ownerName: p.profile.owner?.name ?? '',
    },
    networkAccount: p.networkAccount
      ? {
          id: p.networkAccount.id,
          networkKey: p.networkAccount.networkKey,
          loginEmail: p.networkAccount.loginEmail,
          payoutMethod: p.networkAccount.payoutMethod,
          payoutDestination: p.networkAccount.payoutDestination,
          registeredAt: dateStr(p.networkAccount.registeredAt),
          approvalStatus: p.networkAccount.approvalStatus,
          selfHostedOfferId: p.networkAccount.selfHostedOfferId,
          hasPassword: p.networkAccount.passwordEnc != null,
        }
      : null,
    refLinks: p.refLinks.map((l) => ({
      id: l.id,
      code: l.code,
      seq: l.seq,
      currentViaCode: l.currentViaCode,
      fullUrl: l.fullUrl,
      label: l.label,
    })),
  }));

  return (
    <div className="aod-tab-profile" data-tab="profile">
      {/* Quét Thông Tin Dự Án · spec:352-403 · restyle in place per D387 · γ
          owns compact branch L334-460 + TC chip labels + writeBack footer. */}
      <DomainEnrichmentPanelServer
        domain={offer.landingDomain ?? ''}
        mode="profile-compact-2-cards"
        writeBack={{ offerId: offer.id, applyToNullOnly: true }}
        viewAllHref={`/traffic-analysis?domains=${encodeURIComponent(offer.landingDomain ?? '')}`}
      />

      {/* Hồ sơ dự án + Affiliate Profiles accordion + Save bar · spec:405-500. */}
      <ProfileForm
        offerId={offer.id}
        initial={initial}
        taxonomies={taxonomies}
        showMoney={showMoney}
        canSeeSecret={canSeeSecret}
        canManage={canManage}
        canGenerateOfferCode={canManage}
        participations={rows}
      />
    </div>
  );
}
