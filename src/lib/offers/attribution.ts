// K-AFFPROFILE-MODEL M1 · 2026-09-13 · D425 CID → RefLink · D424 rollup helpers
// Server-only helpers that resolve the RefLink → Participation → Profile → Offer
// chain for CIDs and money rows. Consumers (cockpit rollup, analytics-hub deep
// links, commission-import, treasury topup/expense) MUST use these instead of
// re-deriving the join — keeps N+1 boundaries visible in one place.
//
// GUARD: no attribution helper accepts workspaceId from a caller-supplied param;
// call sites pass the Prisma row (which already carries workspaceId from a
// query scoped by visibleAccountsFilter or similar). See ARCH §2.3.
//
// D148 THỪA KẾ: `import { offerIdOfAccount, participationOfLink } from '@/lib/offers/attribution'`

import 'server-only';
import { prisma } from '@/lib/db';

/* consumer: M2 · all four helpers below have ZERO M1 consumers on landing.
   They exist so that M2's cockpit/list.ts/34-file consumer sweep has a single
   attribution shim to import from (D148 THỪA KẾ · D275 two doors). Deferral
   is intentional per Master 2 ruling (Ask 3 · 2026-09-13); K-AFFPROFILE-
   CONSUMER-SWEEP-M2 debt block tracks the migration. Guard tests in
   tests/kt-attribution.test.mjs assert exports + fallback behaviour. */

/**
 * Resolve the AffiliateOffer id for a GoogleAdsAccount via its refLink.
 * Legacy path (affiliateOfferId) is still respected during M1 (M2 drops it) —
 * refLink takes precedence when set.
 *
 * Shape typed loosely to accept any row containing the two attribution FKs.
 * consumer: M2 (no M1 caller · exported for the M2 consumer sweep).
 */
export async function offerIdOfAccount(
  account: { refLinkId?: number | null; affiliateOfferId?: number | null } | null,
): Promise<number | null> {
  if (!account) return null;
  if (account.refLinkId != null) {
    const link = await prisma.refLink.findUnique({
      where: { id: account.refLinkId },
      select: { participation: { select: { offerId: true } } },
    });
    return link?.participation.offerId ?? null;
  }
  return account.affiliateOfferId ?? null;
}

/**
 * List RefLink ids under an offer, walking offer → participations → refLinks.
 * Empty array on unknown offer or offer with no participations yet.
 * consumer: M2 (no M1 caller · exported for the M2 consumer sweep).
 */
export async function linkIdsOfOffer(offerId: number): Promise<number[]> {
  const rows = await prisma.refLink.findMany({
    where: { participation: { offerId } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

/**
 * Resolve the OfferProfileParticipation row for a link, including its offer +
 * profile + code fields. Null on unknown link.
 * consumer: M2 (no M1 caller · exported for the M2 consumer sweep).
 */
export async function participationOfLink(refLinkId: number) {
  const link = await prisma.refLink.findUnique({
    where: { id: refLinkId },
    select: {
      id: true,
      code: true,
      currentViaCode: true,
      participation: {
        select: {
          id: true,
          code: true,
          offerId: true,
          profileId: true,
          networkAccountId: true,
          offer: { select: { id: true, projectCode: true, offerName: true, landingDomain: true } },
          profile: { select: { id: true, profileCode: true, fullName: true, ownerUserId: true } },
        },
      },
    },
  });
  return link;
}

/**
 * Convenience: resolve the offerId of a participation without extra joins.
 * consumer: M2 (no M1 caller · exported for the M2 consumer sweep).
 */
export async function offerIdOfParticipation(participationId: number): Promise<number | null> {
  const row = await prisma.offerProfileParticipation.findUnique({
    where: { id: participationId },
    select: { offerId: true },
  });
  return row?.offerId ?? null;
}
