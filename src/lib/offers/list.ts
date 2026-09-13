// IA/N1b-1 (2026-08-12) — helper `listOffers` dùng chung cho:
//   · GET /api/offers (route.ts) — public endpoint
//   · /affiliate-offers RSC (page.tsx) — server component gọi trực tiếp (KT/K2b đổi tên)
// 🟥 Luật mẹ second-copy: cùng logic 4 tab + landingDomain filter + workspace
// scope + mask STAFF PHẢI ở 1 chỗ. Bản thứ 2 = drift ở lần sửa đầu tiên.

import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { scopeWorkspaceId } from '../ws-scope';
import { type Session } from '../auth';
import { hasPermission } from '../permissions/server';
import { maskOfferForMember } from './mask';

export type OfferTab = 'research' | 'running' | 'blacklist' | 'all';

export type OfferListItem = Awaited<ReturnType<typeof listOffersRaw>>[number] & {
  hasEmptyDomain: boolean;
};

// 🟥 Export vì POST /api/offers dùng lại cùng shape để trả offer created —
// 1 nguồn shape, không chép tay.
export const OFFER_SELECT_FULL = {
    id: true,
    workspaceId: true,
    offerName: true,
    landingDomain: true,
    refCode: true,
    parentOfferId: true,
    projectCode: true,
    niche: true,
    stage: true,
    regStatus: true,
    status: true,
    trafficMonthly: true,
    commissionPct: true,
    minPay: true,
    payoutAmount: true,
    payoutPct: true,
    payoutTerms: true,
    payoutModel: true,
    affiliateNetwork: true,
    defaultCurrency: true,
    // K7b V1 · 5 cột hồ sơ. K-AFFPROFILE-MODEL M2 (2026-09-13 · Master 2 · D434/
    // D438): ppcStatus DROPPED (Taxonomy PPC_STATUS retired · D434). AffiliateOfferCriterion
    // table dropped in this kỳ → criteria include already gone.
    startedAt: true,
    stoppedAt: true,
    nicheMajor: true,
    supportEmail: true,
    rating: true,
    // K-AFFPROFILE-MODEL M2 (2026-09-13 · D420/D426 · R-M4):
    // 5 legacy account cols (regEmail · kycName · walletType · walletAddress ·
    // registeredAt) + regPasswordEnc DROPPED. Password + credentials now live
    // on AffiliateNetworkAccount. Consumers that displayed these fields on the
    // offer surface (ProfileForm/ProfileTab) reach through the new picker +
    // /affiliate-accounts page instead.
    assignedEmployee: { select: { id: true, name: true } },
    createdById: true,
    searchedAt: true,
    notes: true,
    createdAt: true,
    updatedAt: true,
    // K-AFFPROFILE-MODEL M2 (2026-09-13 · D401 + D438):
    // _count includes both `childOffers` (legacy · rows = 0 post-M2 seed DELETE
    // · col kept nullable per D438 defer for kỳ 4/5 sweep) and `participations`
    // (new attribution unit). Consumers should prefer `participations` count;
    // `childOffers` is 0 for every offer post-M2 seed DELETE.
    _count: { select: { assignedAccounts: true, childOffers: true, participations: true, commissions: true } },
} as const;

async function listOffersRaw(where: Prisma.AffiliateOfferWhereInput, take: number) {
  return prisma.affiliateOffer.findMany({
    where,
    select: OFFER_SELECT_FULL,
    orderBy: { updatedAt: 'desc' },
    take,
  });
}

/**
 * List offer cha (parentOfferId=null) theo tab vòng đời + search.
 * Trả về items đã mask theo role (STAFF null cột tiền) + cờ `hasEmptyDomain`.
 *
 * Điều kiện SQL từng tab (PLAN-IA §4.1):
 *   research  · status=ACTIVE · landingDomain<>'' · 0 CID gán
 *   running   · landingDomain<>'' · ≥1 CID gán (qua offer hoặc con)
 *   blacklist · status=BLACKLISTED · landingDomain<>'' (N4a sẽ thêm value)
 *   all       · không lọc — HIỆN offer landingDomain='' kèm cờ hasEmptyDomain
 */
export async function listOffers(
  session: Session,
  opts: { tab: OfferTab; q: string; take?: number },
): Promise<{ items: OfferListItem[]; showMoney: boolean }> {
  const { tab, q } = opts;
  const take = opts.take ?? 500;

  const ws = session.isSystem ? undefined : await scopeWorkspaceId(session);
  const wsClause: Record<string, unknown> = ws === undefined
    ? {}
    : { workspaceId: ws === -1 ? -1 : ws };

  const parentOnly = { parentOfferId: null };
  const emptyDomainExcluded = { landingDomain: { not: '' } };

  let tabClause: Record<string, unknown> = {};
  if (tab === 'research') {
    tabClause = {
      AND: [
        emptyDomainExcluded,
        { status: 'ACTIVE' },
        {
          assignedAccounts: { none: {} },
          childOffers: { none: { assignedAccounts: { some: {} } } },
        },
      ],
    };
  } else if (tab === 'running') {
    tabClause = {
      AND: [
        emptyDomainExcluded,
        {
          OR: [
            { assignedAccounts: { some: {} } },
            { childOffers: { some: { assignedAccounts: { some: {} } } } },
          ],
        },
      ],
    };
  } else if (tab === 'blacklist') {
    tabClause = { AND: [emptyDomainExcluded, { status: 'BLACKLISTED' }] };
  }

  const qClause = q
    ? {
        OR: [
          { projectCode: { contains: q } },
          { landingDomain: { contains: q.toLowerCase() } },
          { offerName: { contains: q } },
        ],
      }
    : {};

  const where = {
    AND: [wsClause, parentOnly, tabClause, qClause].filter((c) => Object.keys(c).length > 0),
  };

  const rows = await listOffersRaw(where, take);
  // §K6-β3-b · D170·D171 · CỬA 1 · wsId TỪ PHIÊN (không nhận wsId ngoài).
  // Đọc Permission bảng cho permKey 'commission' — D044 Metrics · §HF-GRANT-
  // MODEL "vắng hàng = TỪ CHỐI" cover tất cả bậc vai. Thay hard-code hasWsRole
  // ⇒ Mastermind bỏ tick commission ⇒ LEADER mất mask ngay (β3-a foundation).
  const showMoney = await hasPermission(session, 'commission');

  const items = rows.map((r) => ({
    ...maskOfferForMember(r, showMoney),
    hasEmptyDomain: r.landingDomain === '',
  }));

  return { items, showMoney };
}
