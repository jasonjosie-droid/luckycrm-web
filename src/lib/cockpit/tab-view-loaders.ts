// IA/N1b-2 (2026-08-12) · Cockpit tab-view loaders — TÁCH khỏi
// campaigns/overview/page.tsx (:103-292) để tab Cockpit ở /affiliate-offers/[id]
// gọi CÙNG các hàm — chống second-copy [[second-copy-always-drifts]].
// KT/K2b (2026-08-14) — đổi tên route sang /affiliate-offers (D64).
//
// 4 loader:
//   · loadCampaignsForProject → W22 (KHÔNG SUM chéo ngày — dùng
//     latestMetricPerCampaign, memory `campaign-daily-metric-is-snapshot`).
//   · loadCidCards             → W14 (mọi vai trò thấy — DATA_CONTRACT §5b).
//   · loadCommissionByPeriod   → W16 (chỉ USD cross-currency ⇒ so cùng trục).
//   · loadTeamLeaderboard      → W15 (LEADER+ tự gác ở caller).
//
// KHÔNG chép công thức, KHÔNG viết bản thứ hai (§4.5 chốt "TÁI DÙNG").

import { prisma } from '@/lib/db';
import { latestMetricPerCampaign } from '@/lib/analytics/campaign-metric-latest';
import { earnedMonthOf } from '@/lib/analytics/earned-month';
import { num } from '@/lib/dashboard/compute-metrics';

// ─── W22 · Campaigns ────────────────────────────────────────────────────────

export type CampaignRow = {
  id: number;
  campaignName: string;
  status: string | null;
  biddingStrategyType: string | null;
  currency: string | null;
  costCumulative: number | null;
  clicks: number | null;
  impressions: number | null;
  cpcNative: number | null;
};

export async function loadCampaignsForProject(accountIds: number[]): Promise<CampaignRow[]> {
  if (accountIds.length === 0) return [];
  const [campaigns, metricRowsRaw] = await Promise.all([
    prisma.campaign.findMany({
      where: { accountId: { in: accountIds } },
      select: {
        id: true,
        campaignName: true,
        status: true,
        biddingStrategyType: true,
        currency: true,
      },
      take: 500,
    }),
    prisma.campaignDailyMetric.findMany({
      where: { campaign: { accountId: { in: accountIds } } },
      select: { campaignId: true, date: true, cost: true, clicks: true, impressions: true },
      take: 20_000,
    }),
  ]);
  const latest = latestMetricPerCampaign(metricRowsRaw, (r) => r.campaignId);
  const byCampaign = new Map<number, (typeof latest)[number]>();
  for (const m of latest) byCampaign.set(m.campaignId, m);
  const out: CampaignRow[] = campaigns.map((c) => {
    const m = byCampaign.get(c.id);
    // 🟥 null-preserving (CANON §4b · 2026-08-11): không có metric ⇒ null,
    // KHÔNG coerce về 0. UI hiện "—" cho null; "0" chỉ khi thật sự đo được 0.
    const costCumulative = m ? num(m.cost) : null;
    const clicks = m?.clicks ?? null;
    const impressions = m?.impressions ?? null;
    return {
      id: c.id,
      campaignName: c.campaignName,
      status: c.status,
      biddingStrategyType: c.biddingStrategyType,
      currency: c.currency,
      costCumulative,
      clicks,
      impressions,
      cpcNative: clicks != null && clicks > 0 && costCumulative != null ? costCumulative / clicks : null,
    };
  });
  out.sort((a, b) => (b.costCumulative ?? 0) - (a.costCumulative ?? 0));
  return out.slice(0, 30);
}

// ─── W14 · Cards ────────────────────────────────────────────────────────────

export type CardEntry = { brand: string; last4: string; lastSeen: string | null };
export type CidCards = { cid: string; cards: CardEntry[]; lastPeriod: string | null };

export async function loadCidCards(
  accountIds: number[],
  workspaceIds: number[],
): Promise<Map<string, CidCards>> {
  if (accountIds.length === 0) return new Map();
  const rows = await prisma.accountStatementPeriod.findMany({
    where: {
      accountId: { in: accountIds },
      ...(workspaceIds.length ? { workspaceId: { in: workspaceIds } } : {}),
    },
    select: { cid: true, year: true, month: true, cards: true },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
    take: 500,
  });
  const map = new Map<string, CidCards>();
  for (const r of rows) {
    if (map.has(r.cid)) continue;
    const cards: CardEntry[] = Array.isArray(r.cards)
      ? (r.cards as unknown as CardEntry[]).filter(
          (c) => c && typeof c === 'object' && typeof c.brand === 'string' && typeof c.last4 === 'string',
        )
      : [];
    map.set(r.cid, {
      cid: r.cid,
      cards,
      lastPeriod: `${r.year}-${String(r.month).padStart(2, '0')}`,
    });
  }
  return map;
}

// ─── W16 · Commission by period ─────────────────────────────────────────────

export type CommByPeriod = {
  earnedMonth: string;
  status: string;
  grossUsd: number;
  count: number;
  lastReceivedAt: Date | null;
  /** K-AOD-β · D398 · latest CommissionEntry.createdAt in the (earnedMonth,
   *  status) group. Feeds the TIMELINE sub-line "cập nhật dd/mm/yyyy" for
   *  non-RECEIVED rows (RECEIVED rows show `lastReceivedAt` per spec:284/296). */
  lastUpdatedAt: Date | null;
  /**
   * 🟥 K-MONEY-GRAIN kỳ 4 M2 (2026-09-20 · D424 SUPERSEDES D137) — grain
   * shift from (offerId × earnedMonth × status) to (refLinkId × earnedMonth
   * × status). UNION discipline: new-shape rows (refLinkId != null) surface
   * linkCode + viaCode + participationCode; legacy rows (refLinkId == null)
   * bucket per offerId with all three null. Consumer: OfferCockpitView
   * TIMELINE — sub-line renders `<code> · ?via=<viaCode>` when present.
   */
  linkCode: string | null;
  viaCode: string | null;
  participationCode: string | null;
  refLinkId: number | null;
};

export async function loadCommissionByPeriod(offerIds: number[]): Promise<CommByPeriod[]> {
  if (offerIds.length === 0) return [];
  const rows = await prisma.commissionEntry.findMany({
    where: { affiliateOfferId: { in: offerIds } },
    select: {
      affiliateOfferId: true,
      earnedMonth: true,
      entryDate: true,
      status: true,
      grossAmount: true,
      currency: true,
      receivedAt: true,
      // K-AOD-β · added to the SAME select (RULES_COMMON §4 vế 6 · 0 new query ·
      // 0 new round-trip). Consumer: TIMELINE rows in OfferCockpitView (β).
      createdAt: true,
      // K-MONEY-GRAIN kỳ 4 M2 · D424 grain shift · additive select (0 extra
      // query · 1 join hop). refLink → participation → code drives the
      // TIMELINE sub-line surface.
      refLinkId: true,
      refLink: {
        select: {
          code: true,
          currentViaCode: true,
          participation: { select: { code: true } },
        },
      },
    },
    take: 2000,
  });
  const map = new Map<string, CommByPeriod>();
  for (const r of rows) {
    if ((r.currency || '').toUpperCase() !== 'USD') continue;
    const em = earnedMonthOf({ earnedMonth: r.earnedMonth, entryDate: r.entryDate });
    // K-MONEY-GRAIN kỳ 4 M2 · D424 · UNION grain: `L<id>` for new-shape rows,
    // `O<offerId>` for legacy fallback (Cách A · pre-golive · D079).
    const grainKey = r.refLinkId != null ? `L${r.refLinkId}` : `O${r.affiliateOfferId}`;
    const key = `${grainKey}|${em}|${r.status}`;
    const prev = map.get(key);
    const gross = num(r.grossAmount);
    if (!prev) {
      map.set(key, {
        earnedMonth: em,
        status: r.status,
        grossUsd: gross,
        count: 1,
        lastReceivedAt: r.receivedAt,
        lastUpdatedAt: r.createdAt,
        linkCode: r.refLink?.code ?? null,
        viaCode: r.refLink?.currentViaCode ?? null,
        participationCode: r.refLink?.participation?.code ?? null,
        refLinkId: r.refLinkId ?? null,
      });
    } else {
      prev.grossUsd += gross;
      prev.count += 1;
      if (r.receivedAt && (!prev.lastReceivedAt || r.receivedAt > prev.lastReceivedAt)) {
        prev.lastReceivedAt = r.receivedAt;
      }
      if (r.createdAt && (!prev.lastUpdatedAt || r.createdAt > prev.lastUpdatedAt)) {
        prev.lastUpdatedAt = r.createdAt;
      }
      // First non-null refLink meta in the group wins the label (Path C · a
      // single new-shape group may span rows written before/after viaCode edit
      // · currentViaCode is a snapshot of the latest state).
      if (prev.linkCode == null && r.refLink?.code) {
        prev.linkCode = r.refLink.code;
        prev.viaCode = r.refLink.currentViaCode ?? null;
        prev.participationCode = r.refLink.participation?.code ?? null;
      }
    }
  }
  const out = [...map.values()];
  out.sort((a, b) => (a.earnedMonth < b.earnedMonth ? 1 : a.earnedMonth > b.earnedMonth ? -1 : a.status.localeCompare(b.status)));
  return out.slice(0, 20);
}

// ─── W15 · Team leaderboard ─────────────────────────────────────────────────

export type TeamRow = {
  employeeId: number;
  name: string;
  refCount: number;
  cidCount: number;
};

export async function loadTeamLeaderboard(refIds: number[]): Promise<TeamRow[]> {
  if (refIds.length === 0) return [];
  const refs = await prisma.affiliateOffer.findMany({
    where: { id: { in: refIds }, assignedEmployeeId: { not: null } },
    select: {
      assignedEmployeeId: true,
      assignedEmployee: { select: { id: true, name: true } },
      assignedAccounts: { select: { id: true } },
    },
  });
  const byEmp = new Map<number, TeamRow>();
  for (const r of refs) {
    if (!r.assignedEmployee || r.assignedEmployeeId == null) continue;
    const key = r.assignedEmployeeId;
    const prev = byEmp.get(key);
    const cidCount = r.assignedAccounts.length;
    if (!prev) {
      byEmp.set(key, {
        employeeId: key,
        name: r.assignedEmployee.name,
        refCount: 1,
        cidCount,
      });
    } else {
      prev.refCount += 1;
      prev.cidCount += cidCount;
    }
  }
  return [...byEmp.values()].sort((a, b) => b.cidCount - a.cidCount);
}
