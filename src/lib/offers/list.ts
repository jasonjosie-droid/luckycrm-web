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
  createdByName: string | null;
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
    // K7b (2026-08-17): tc1..tc4 đã bỏ (D79 · prod 0 tick khi đo) — thay bằng bảng
    // nối AffiliateOfferCriterion (dropdown tiêu chí theo nhánh · V3).
    // K7b V1 · 6 cột hồ sơ:
    startedAt: true,
    stoppedAt: true,
    ppcStatus: true,
    nicheMajor: true,
    supportEmail: true,
    rating: true,
    // K7b V4 · 5 cột tài khoản (KHÔNG select regPasswordEnc — bí mật, đường đọc
    // riêng có gate FOUNDER+ server-side; list view chỉ cần biết `hasRegPassword`).
    regEmail: true,
    kycName: true,
    walletType: true,
    walletAddress: true,
    registeredAt: true,
    assignedEmployee: { select: { id: true, name: true } },
    createdById: true,
    searchedAt: true,
    notes: true,
    createdAt: true,
    updatedAt: true,
    _count: { select: { assignedAccounts: true, childOffers: true, commissions: true } },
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

  // Resolve createdBy tên: soft FK (no @relation trong schema — theo tiền lệ
  // CommissionEntry.createdById + 6 mô hình khác, để xoá User không cascade
  // sang money rows). Query 1 batch, map vào items.
  const createdByIds = Array.from(
    new Set(rows.map((r) => r.createdById).filter((v): v is number => v != null)),
  );
  const users = createdByIds.length
    ? await prisma.user.findMany({
        where: { id: { in: createdByIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.name || u.email || `user#${u.id}`]));

  const items = rows.map((r) => ({
    ...maskOfferForMember(r, showMoney),
    hasEmptyDomain: r.landingDomain === '',
    createdByName: r.createdById != null ? (userMap.get(r.createdById) ?? null) : null,
  }));

  return { items, showMoney };
}
