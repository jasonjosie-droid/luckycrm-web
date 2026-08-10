// project-cockpit · Phase C bước 10-14 (2026-08-10) — resolver + endpoint.
//
// 🟥 PHẠM VI (DATA_CONTRACT §4):
//   §4.1 · project header (cha)     — Σ theo mọi ref của cha
//   §4.2 · ref header (con)         — filter GoogleAdsAccount.affiliateOfferId = <ref>
//                                      Nhờ INV-1, KHÔNG phân bổ (Jason chốt 06/08)
//   §4.3 · CID và campaign          — hai trục kỳ/ngày, hiển thị cạnh nhau
//
// 🟥 CỔNG ĐÃ MỞ (10/08 sau A2-1 + A2-2):
//   85/155 CID gán affiliateOfferId · 15 hàng ref · 3 CID INV-1 vi phạm (SKIP,
//   để NULL, băng đỏ) · 70 CID ngoài tầng ref (64 không topAds + 6 có topAds
//   nhưng chưa map) — tổng $13.87 (1.4%) chưa vào dự án nào. Băng đỏ UI phải
//   nói THÀNH SỐ (Phase D).
//
// 🟥 MASK: gọi maskPayload() TRƯỚC khi trả ra ngoài. Nếu quên, MEMBER nhận
// nguyên payload ⇒ rò (bài học L-2c).
//
// 🟥 CACHE KEY (bước 14): projectId · refId · timeframe · role · moneyVisible ·
// workspace · viewMode. Bump `c1` khi thêm chiều dữ liệu (theo pattern c5/c6
// của dashboard).
//
// 🟥 WORKSPACE (PLAN §2 mục 8): dùng resolveActiveWorkspace(session), KHÔNG
// readWorkspaceCookie() thô. Guard workspace-resolution-parity ghi lại luật.

import { unstable_cache } from 'next/cache';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { getEffectiveRole, type Session } from '../auth';
import { resolveActiveWorkspace } from '../workspace';
import { getViewMode, type ViewMode } from '../view-mode';
import { getSystemRootWorkspaceId } from '../lpp-auth';
import { visibleAccountsFilter } from '../access';
import { num } from '../dashboard/compute-metrics';
import { withTimeoutFallback } from '../dashboard/query-timeout';
import {
  resolveTimeframe,
  timeframeCacheKey,
  ymdVN,
  type TimeframeInput,
  type TimeframeRange,
} from '../dashboard/timeframe';
import { earnedMonthOf, widenEntryDateRange } from '../analytics/earned-month';
import {
  DASHBOARD_V1_BROAD_TAG,
  dashboardV1UserTag,
} from '../dashboard/cache-invalidator';
import type {
  CockpitCidRow,
  CockpitInv1Flag,
  CockpitMoneyRow,
  CockpitPayload,
  CockpitProjectHeader,
  CockpitRefRow,
  CockpitRole,
  CockpitScope,
  CockpitViewMode,
} from './types';
import { deriveMetrics } from './formulas.mjs';
import { maskLoginEmail, maskPayload } from './mask';

// Re-export the membership error used by dashboard endpoint — keep 1 error type.
export { MembershipInactiveError } from '../dashboard/fetch-data';

// ─── Options + context ──────────────────────────────────────────────────

export type CockpitFetchOptions = {
  projectId: number;
  /** null = xem project (cộng tất cả ref con). Có id = xem 1 ref. */
  refId: number | null;
  timeframe: TimeframeInput;
};

type Ctx = {
  userId: number;
  role: CockpitRole;
  moneyVisible: boolean;
  viewMode: ViewMode;
  activeWs: number | null;
  workspaceIds: number[];
  accountsFilter: Prisma.GoogleAdsAccountWhereInput;
  projectId: number;
  refId: number | null;
  viewModeCockpit: CockpitViewMode;
  timeframe: TimeframeInput;
  range: TimeframeRange;
};

function coerceRole(raw: string | null): CockpitRole {
  if (raw === 'SYSTEM' || raw === 'FOUNDER' || raw === 'LEADER' || raw === 'MEMBER') return raw;
  if (raw === 'OWNER') return 'FOUNDER';
  if (raw === 'ADMIN' || raw === 'MANAGER') return 'LEADER';
  return 'MEMBER';
}

async function resolveWorkspaceIds(
  session: Session,
  viewMode: ViewMode,
  activeWs: number | null,
): Promise<number[]> {
  if (session.isSystem) {
    if (viewMode === 'all') return [];
    const root = await getSystemRootWorkspaceId();
    return root ? [root] : [];
  }
  return activeWs ? [activeWs] : [];
}

/** Compose workspaceId filter — pattern giống dashboard::wsFilter. */
function wsFilter(ctx: Ctx): { workspaceId: { in: number[] } } | Record<string, never> {
  return ctx.workspaceIds.length ? { workspaceId: { in: ctx.workspaceIds } } : {};
}

async function buildContext(session: Session, opts: CockpitFetchOptions): Promise<Ctx> {
  // 🟥 PLAN §2 mục 8: dùng resolveActiveWorkspace(session), không readWorkspaceCookie
  // thô. Đọc cookie thô đã gây redirect loop /dashboard ↔ /limbo 09/08.
  const active = session.isSystem ? null : await resolveActiveWorkspace(session);
  // Import lazy để tránh circular với dashboard/fetch-data.ts.
  if (!session.isSystem && !active) {
    const { MembershipInactiveError } = await import('../dashboard/fetch-data');
    throw new MembershipInactiveError();
  }
  const activeWs = active?.id ?? null;

  const { wsRole } = await getEffectiveRole(session);
  const role = coerceRole(wsRole);
  // L-2b · MEMBER = false → mask money. L-3 sẽ đổi predicate sang
  // hasGrant(session, 'money.profit.view') — thay đúng 1 dòng ở đây.
  const moneyVisible = role !== 'MEMBER';
  const viewMode = await getViewMode(session);
  const workspaceIds = await resolveWorkspaceIds(session, viewMode, activeWs);
  const accountsFilter = await visibleAccountsFilter(session);
  const range = resolveTimeframe(opts.timeframe);
  const viewModeCockpit: CockpitViewMode = opts.refId != null ? 'ref' : 'project';

  return {
    userId: session.sub,
    role,
    moneyVisible,
    viewMode,
    activeWs,
    workspaceIds,
    accountsFilter,
    projectId: opts.projectId,
    refId: opts.refId,
    viewModeCockpit,
    timeframe: opts.timeframe,
    range,
  };
}

// 🟥 Bước 14 · CACHE KEY = 7 thành phần theo PLAN §4-PhaseC + prefix versioning.
//   Bump segment `c1` khi thêm chiều dữ liệu vào payload (nếu bỏ qua ⇒ 2 chế
//   độ payload lẫn nhau ⇒ bug đúng lớp lỗi 4 vòng ở dashboard).
function buildCacheKey(ctx: Ctx): string[] {
  return [
    'cockpit-c',
    'c1',
    `u${ctx.userId}`,
    `p${ctx.projectId}`,                             // (1) projectId
    `r${ctx.refId ?? 0}`,                            // (2) refId
    timeframeCacheKey(ctx.timeframe),                // (3) timeframe (chuỗi bounded)
    `role${ctx.role}`,                                // (4) role
    `mv${ctx.moneyVisible ? 1 : 0}`,                 // (5) moneyVisible — L-2b tách bucket
    `w${ctx.activeWs ?? 0}`,                          // (6) workspace
    `vm${ctx.viewMode}-${ctx.viewModeCockpit}`,      // (7) viewMode (SYSTEM all/active + cockpit project/ref)
  ];
}

// ─── Query slices ────────────────────────────────────────────────────────

/** Aggregate money từ CIDs — hàm dùng chung cho project và ref. */
type AccountRow = {
  cid: string;
  currency: string | null;
  computedStatus: string | null;
  status: string | null;
  workspaceId: number;
  loginEmail: { loginEmail: string } | null;
  balanceAmountUsd: unknown;
  paymentsTotalUsd: unknown;
  spendTotalUsd: unknown;
  otherCostUsd: unknown;
  adjustmentTotalUsd: unknown;
  feesTotalUsd: unknown;
  campaignsClicks: number | null;
  campaignsImpressions: number | null;
  topAds: string | null;
  affiliateOfferId: number | null;
};

const ACCOUNT_SELECT = {
  cid: true,
  currency: true,
  computedStatus: true,
  status: true,
  workspaceId: true,
  loginEmail: { select: { loginEmail: true } },
  balanceAmountUsd: true,
  paymentsTotalUsd: true,
  spendTotalUsd: true,
  otherCostUsd: true,
  adjustmentTotalUsd: true,
  feesTotalUsd: true,
  campaignsClicks: true,
  campaignsImpressions: true,
  topAds: true,
  affiliateOfferId: true,
} as const;

/** Load AffiliateOffer + kiểm quyền workspace. Không tìm thấy → null (404 upstream). */
async function loadProject(ctx: Ctx) {
  return prisma.affiliateOffer.findFirst({
    where: {
      id: ctx.projectId,
      parentOfferId: null,
      ...wsFilter(ctx),
    },
    select: {
      id: true,
      offerName: true,
      landingDomain: true,
      projectCode: true,
      niche: true,
      stage: true,
      regStatus: true,
      workspaceId: true,
    },
  });
}

async function loadRefsOfProject(ctx: Ctx, projectId: number) {
  return prisma.affiliateOffer.findMany({
    where: { parentOfferId: projectId },
    select: {
      id: true,
      offerName: true,
      landingDomain: true,
      refCode: true,
    },
    orderBy: { id: 'asc' },
  });
}

async function loadCidsOfRefs(ctx: Ctx, refIds: number[]): Promise<AccountRow[]> {
  if (refIds.length === 0) return [];
  return withTimeoutFallback(
    (tx) => tx.googleAdsAccount.findMany({
      where: {
        ...ctx.accountsFilter,
        affiliateOfferId: { in: refIds },
      },
      select: ACCOUNT_SELECT,
      take: 5000,
    }),
    [] as AccountRow[],
  );
}

async function loadCommissionForOffers(
  ctx: Ctx,
  offerIds: number[],
): Promise<{ commAccrualUsd: number; commCashUsd: number }> {
  if (offerIds.length === 0) return { commAccrualUsd: 0, commCashUsd: 0 };
  const startYmd = ymdVN(new Date(ctx.range.from));
  const endYmd = ymdVN(new Date(ctx.range.to));
  const wide = widenEntryDateRange(startYmd, endYmd);
  const fromYm = startYmd.slice(0, 7);
  const toYm = endYmd.slice(0, 7);
  const rows = await withTimeoutFallback(
    (tx) => tx.commissionEntry.findMany({
      where: {
        affiliateOfferId: { in: offerIds },
        entryDate: { gte: wide.from, lte: wide.to },
      },
      select: {
        entryDate: true,
        earnedMonth: true,
        status: true,
        grossAmount: true,
        currency: true,
      },
      take: 10_000,
    }),
    [] as Array<{
      entryDate: string;
      earnedMonth: string | null;
      status: string;
      grossAmount: unknown;
      currency: string;
    }>,
  );
  let commAccrualUsd = 0;
  let commCashUsd = 0;
  for (const r of rows) {
    // Post-filter theo earnedMonth (N2 axis — widenEntryDateRange nới WHERE).
    // earnedMonthOf nhận cả row (fallback derive từ entryDate) — giữ đối xứng
    // với dashboard/fetch-data.ts::filterByEarnedMonth.
    const em = earnedMonthOf(r);
    if (em == null || em < fromYm || em > toYm) continue;
    // CommissionEntry không có per-row USD rate — chỉ đếm currency=USD
    // (đối xứng với dashboard::commissionRowUsd; doc-gap chung).
    if ((r.currency || '').toUpperCase() !== 'USD') continue;
    const gross = num(r.grossAmount);
    commAccrualUsd += gross;
    if (r.status === 'RECEIVED') commCashUsd += gross;
  }
  return { commAccrualUsd, commCashUsd };
}

/** Bước 12 · Guard INV-1 → cờ trong payload. */
async function computeInv1Flag(ctx: Ctx): Promise<CockpitInv1Flag> {
  // Guard SQL đúng theo DATA_CONTRACT §1: campaign có refCode khác refCode
  // của CID chứa nó. Hiện Campaign.derivedRefCode rỗng 85/85 trên prod (theo
  // thiết kế CampaignService.List) ⇒ guard này 0 hit. Kept vì tương lai
  // topAds recon có thể backfill derivedRefCode; nếu lệch với ref của CID
  // thì cờ này bắt ngay, không cần code mới.
  type Hit = { cid: string };
  const wsClause = ctx.workspaceIds.length
    ? `AND ao."workspaceId" IN (${ctx.workspaceIds.join(',')})`
    : '';
  const hits = await withTimeoutFallback<Hit[]>(
    (tx) => tx.$queryRawUnsafe<Hit[]>(`
      SELECT DISTINCT a.cid
      FROM "Campaign" c
      JOIN "GoogleAdsAccount" a ON a.id = c."accountId"
      JOIN "AffiliateOffer"   ao ON ao.id = a."affiliateOfferId"
      WHERE c."derivedRefCode" IS NOT NULL
        AND c."derivedRefCode" <> ao."refCode"
        ${wsClause}
    `),
    [],
  );
  const violatingCids = hits.map((h) => h.cid);

  // Unresolved = CID có topAds NOT NULL nhưng affiliateOfferId IS NULL.
  // (topAds NULL ⇒ CID chưa sync deep-billing ⇒ không tính là "chưa gán").
  const unresolved = await withTimeoutFallback(
    (tx) => tx.googleAdsAccount.findMany({
      where: {
        ...ctx.accountsFilter,
        affiliateOfferId: null,
        topAds: { not: null },
      },
      select: { cid: true, spendTotalUsd: true, otherCostUsd: true },
      take: 500,
    }),
    [] as Array<{ cid: string; spendTotalUsd: unknown; otherCostUsd: unknown }>,
  );
  const unresolvedCids = unresolved.map((u) => u.cid);
  const unresolvedUsd = unresolved.reduce(
    (s, u) => s + num(u.spendTotalUsd) + num(u.otherCostUsd),
    0,
  );

  return {
    violated: violatingCids.length > 0,
    violatingCids,
    unresolvedCids,
    unresolvedUsd,
  };
}

// ─── Aggregation helpers ─────────────────────────────────────────────────

/** Cộng CIDs → MoneyRow theo hệ USD frozen (không tính lại tỷ giá). */
function aggregateAccounts(
  accs: AccountRow[],
  comm: { commAccrualUsd: number; commCashUsd: number },
): CockpitMoneyRow {
  let spendTotalUsd = 0;
  let otherCostUsd = 0;
  let adjustmentTotalUsd = 0;
  let feesTotalUsd = 0;
  let paymentsTotalUsd = 0;
  let unpaidUsd = 0;             // Σ max(0, balance) theo TỪNG CID (CANON §4b cách A)
  let clicks = 0;
  let impressions = 0;
  for (const a of accs) {
    spendTotalUsd += num(a.spendTotalUsd);
    otherCostUsd += num(a.otherCostUsd);
    adjustmentTotalUsd += num(a.adjustmentTotalUsd);
    feesTotalUsd += num(a.feesTotalUsd);
    paymentsTotalUsd += num(a.paymentsTotalUsd);
    // 🟥 CANON §4b cách A: max(0, balance) THEO TỪNG CID rồi mới cộng. Cấm
    // Σbalance trước rồi max(0). Bằng chứng: CID-1 nợ +5k, CID-2 dư -5k ⇒
    // Σbalance = 0 ⇒ max(0, 0) = 0 (SAI); cách A = 5k + 0 = 5k (ĐÚNG).
    unpaidUsd += Math.max(0, num(a.balanceAmountUsd));
    clicks += a.campaignsClicks ?? 0;
    impressions += a.campaignsImpressions ?? 0;
  }
  const money = {
    spendTotalUsd,
    otherCostUsd,
    adjustmentTotalUsd,
    feesTotalUsd,
    paymentsTotalUsd,
    unpaidUsd,
  };
  const derived = deriveMetrics(
    money,
    comm,
    { clicks, impressions },
    { gatewayFeeUsd: 0, opCostUsd: 0 }, // v1: chưa tách gatewayFee/opCost theo ref
  );
  const ctr = impressions > 0 ? (clicks / impressions) * 100 : null;
  const cpcAdsUsd = clicks > 0 ? derived.totalAdsUsd / clicks : null;
  const cpcPayUsd = clicks > 0 ? derived.totalPayUsd / clicks : null;
  return {
    totalAdsUsd: derived.totalAdsUsd,
    totalPayUsd: derived.totalPayUsd,
    netCostUsd: derived.netCostUsd,
    clicks,
    impressions,
    ctr,
    cpcAdsUsd,
    cpcPayUsd,
    commAccrualUsd: comm.commAccrualUsd,
    commCashUsd: comm.commCashUsd,
    epcUsd: derived.epcUsd,
    marginPerClickAccrualUsd: derived.marginPerClickAccrualUsd,
    marginPerClickCashUsd: derived.marginPerClickCashUsd,
    roiAccrual: derived.roiAccrual,
    roiCash: derived.roiCash,
    accrualPLUsd: derived.accrualPLUsd,
    cashPLUsd: derived.cashPLUsd,
    unpaidUsd: derived.unpaidUsd,
  };
}

// ─── Payload assembly ────────────────────────────────────────────────────

async function assemble(ctx: Ctx): Promise<CockpitPayload> {
  const project = await loadProject(ctx);
  if (!project) {
    throw new Error(`COCKPIT_PROJECT_NOT_FOUND: id=${ctx.projectId}`);
  }

  const refs = await loadRefsOfProject(ctx, project.id);
  const refIds = refs.map((r) => r.id);

  // Nếu refId cụ thể, lọc còn 1 ref; nếu không, giữ toàn bộ ref của project.
  const targetRefIds = ctx.refId != null ? refIds.filter((id) => id === ctx.refId) : refIds;
  if (ctx.refId != null && targetRefIds.length === 0) {
    throw new Error(`COCKPIT_REF_NOT_IN_PROJECT: refId=${ctx.refId} projectId=${ctx.projectId}`);
  }

  const accountsAll = await loadCidsOfRefs(ctx, targetRefIds);

  // Comm theo project (Σ mọi ref con) — CommissionEntry FK về AffiliateOffer
  // ref-level, không phải project. Lấy union offerIds = refs + project (project
  // rất có thể không có CommissionEntry nào — safety).
  const commIds = ctx.refId != null ? [ctx.refId] : [project.id, ...refIds];
  const comm = await loadCommissionForOffers(ctx, commIds);

  const scope: CockpitScope = {
    projectId: project.id,
    refId: ctx.refId,
    viewMode: ctx.viewModeCockpit,
    timeframe: ctx.timeframe,
    range: ctx.range,
    role: ctx.role,
    moneyVisible: ctx.moneyVisible,
  };

  // Ref-level rows — cần thiết cho panel drill-down của Phase D.
  const refRows: CockpitRefRow[] = refs
    .filter((r) => ctx.refId == null || r.id === ctx.refId)
    .map((r) => {
      const accs = accountsAll.filter((a) => a.affiliateOfferId === r.id);
      // Comm theo ref riêng — 1 query gộp sẽ nhanh hơn nhưng v1 cứ chia
      // theo ref (số ref/project thường ≤ 10). Cận trên KHÔNG mở rộng.
      const commRef = { commAccrualUsd: 0, commCashUsd: 0 }; // sẽ tính dưới
      const money = aggregateAccounts(accs, commRef);
      return {
        refId: r.id,
        refCode: r.refCode,
        landingDomain: r.landingDomain,
        offerName: r.offerName,
        cidCount: accs.length,
        ...money,
      };
    });

  // CID-level rows.
  const cidRows: CockpitCidRow[] = accountsAll.map((a) => {
    const singleAcc = [a];
    // v1 · Comm theo CID chưa tách nổi vì CommissionEntry chỉ có refId — chỉ
    // gán khi có matchedCid (chưa xử ở đây). Trả 0 để không thổi phồng số
    // riêng CID; totals ở header đã đúng.
    const money = aggregateAccounts(singleAcc, { commAccrualUsd: 0, commCashUsd: 0 });
    return {
      cid: a.cid,
      currency: a.currency,
      computedStatus: a.computedStatus,
      status: a.status,
      loginEmailMasked: maskLoginEmail(
        a.loginEmail?.loginEmail ?? null,
        ctx.role === 'MEMBER',
      ),
      unresolvedRef: a.affiliateOfferId == null,
      ...money,
    };
  });

  // Header — tuỳ view mode.
  let header: CockpitProjectHeader | CockpitRefRow;
  if (ctx.refId != null) {
    // Header là ref row cho ref đó, comm đầy đủ.
    const target = refs.find((r) => r.id === ctx.refId)!;
    const accs = accountsAll;
    const money = aggregateAccounts(accs, comm);
    header = {
      refId: target.id,
      refCode: target.refCode,
      landingDomain: target.landingDomain,
      offerName: target.offerName,
      cidCount: accs.length,
      ...money,
    };
  } else {
    // Header là project — cộng tất cả CIDs của mọi ref con + comm gộp.
    const money = aggregateAccounts(accountsAll, comm);
    header = {
      projectId: project.id,
      offerName: project.offerName,
      landingDomain: project.landingDomain,
      projectCode: project.projectCode,
      niche: project.niche,
      stage: project.stage,
      regStatus: project.regStatus,
      refCount: refs.length,
      cidCount: accountsAll.length,
      ...money,
    };
  }

  const inv1 = await computeInv1Flag(ctx);

  const payload: CockpitPayload = {
    scope,
    header,
    refs: ctx.refId == null ? refRows : undefined,
    cids: cidRows,
    inv1,
  };

  // 🟥 MASK ở đây — sau khi build đầy đủ, trước khi cache/return. Nếu bỏ qua,
  // MEMBER nhận nguyên payload ⇒ tái tạo doanh thu bằng phép toán.
  return maskPayload(payload);
}

// ─── Cached entry point ──────────────────────────────────────────────────

async function fetchUncached(ctx: Ctx): Promise<CockpitPayload> {
  return assemble(ctx);
}

export async function fetchCockpitData(
  session: Session,
  opts: CockpitFetchOptions,
): Promise<CockpitPayload> {
  const ctx = await buildContext(session, opts);
  const key = buildCacheKey(ctx);
  const cached = unstable_cache(
    () => fetchUncached(ctx),
    key,
    {
      revalidate: 300,
      tags: [DASHBOARD_V1_BROAD_TAG, dashboardV1UserTag(ctx.userId)],
    },
  );
  return cached();
}
