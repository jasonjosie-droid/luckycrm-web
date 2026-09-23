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
// 🟥 MASK: gọi maskPayload() TRƯỚC khi trả ra ngoài. Nếu quên, STAFF nhận
// nguyên payload ⇒ rò (bài học L-2c).
//
// 🟥 CACHE KEY (bước 14): offerId · refId · timeframe · role · moneyVisible ·
// workspace · viewMode. Bump `c1` khi thêm chiều dữ liệu (theo pattern c5/c6
// của dashboard).
//
// 🟥 WORKSPACE (PLAN §2 mục 8): dùng resolveActiveWorkspace(session), KHÔNG
// readWorkspaceCookie() thô. Guard workspace-resolution-parity ghi lại luật.

import { unstable_cache } from 'next/cache';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { getEffectiveRole, type Session } from '../auth';
import { hasPermission } from '../permissions/server';
import { resolveActiveWorkspace } from '../workspace';
import { getViewMode, type ViewMode } from '../view-mode';
import { visibleAccountsFilter } from '../access';
import { num } from '../dashboard/compute-metrics';
// §HF-3 (28/08) · DI DỜI: takeWithWarn/withTimeoutFallback dời sang nhà chung
// src/lib/query/ để dashboard + cockpit cùng đọc (ARCH §5 · D148 THỪA KẾ).
// Hằng CAP_* cũng ở đó (thay 3 hằng LIMIT_* cục bộ bên dưới).
import {
  CAP_ACCOUNTS,
  CAP_COMMISSION,
  CAP_INV1_UNRESOLVED,
} from '../query/caps';
import { takeWithWarn } from '../query/take-with-warn';
import { withTimeoutFallback } from '../query/timeout';
import {
  resolveTimeframe,
  timeframeCacheKey,
  type TimeframeInput,
  type TimeframeRange,
} from '../dashboard/timeframe';
import {
  DASHBOARD_V1_BROAD_TAG,
  dashboardV1UserTag,
} from '../dashboard/cache-invalidator';
import type {
  CockpitCidRow,
  CockpitInv1Flag,
  CockpitPayload,
  CockpitProjectHeader,
  CockpitRefRow,
  CockpitRole,
  CockpitScope,
  CockpitViewMode,
} from './types';
// §HF-3 · aggregateAccounts DỜI sang sidecar `.mjs` cạnh formulas.mjs
// (ARCH §5 · MASTER phán P1-(c)-REV) để parity test import HÀNG THẬT
// từ node ESM (D281). deriveMetrics/bonusFromAmounts giờ dùng trong sidecar.
import { aggregateAccounts } from './aggregate-accounts.mjs';
import { maskLoginEmail, maskPayload } from './mask';

// Re-export the membership error used by dashboard endpoint — keep 1 error type.
export { MembershipInactiveError } from '../dashboard/fetch-data';

// ─── Options + context ──────────────────────────────────────────────────

// IA/N0 (2026-08-12): opts/Ctx dùng offerId — giá trị là AffiliateOffer.id
// (cha, không phải model Project đã gỡ). Query param công khai `?p=` giữ nguyên.
export type CockpitFetchOptions = {
  offerId: number;
  /** null = xem project (cộng tất cả ref con). Có id = xem 1 ref. */
  refId: number | null;
  timeframe: TimeframeInput;
};

type Ctx = {
  userId: number;
  role: CockpitRole;
  moneyVisible: boolean;
  // §K6-β3-b-2 · D226 (24/08) — permKey `totalBonus` gate tại embed site.
  // Orthogonal với moneyVisible (`commission`): staff có thể có totalBonus
  // nhưng không có commission (tick riêng · D044 Metrics group). Cache key
  // bump segment `tb<0/1>` + version `c3→c4` (khuôn `mv` L-2b · HF-1 `ta`).
  totalBonusVisible: boolean;
  viewMode: ViewMode;
  activeWs: number | null;
  workspaceIds: number[];
  accountsFilter: Prisma.GoogleAdsAccountWhereInput;
  offerId: number;
  refId: number | null;
  viewModeCockpit: CockpitViewMode;
  timeframe: TimeframeInput;
  range: TimeframeRange;
};

// K11 (D95): thang 3 bậc — dữ liệu prod đã UPDATE qua migration V8; coerceRole
// giờ chỉ hợp thức 4 giá trị hợp lệ + fallback STAFF cho lạ.
function coerceRole(raw: string | null): CockpitRole {
  if (raw === 'SYSTEM' || raw === 'FOUNDER' || raw === 'LEADER' || raw === 'STAFF') return raw;
  return 'STAFF';
}

// D464 (Block 2a): elevated scopes to its own validated active workspace like
// everyone — no SYSTEM all-tenant ([]) / system-root branch. No active ws =
// block-all sentinel [-1] (NEVER [] — an empty array means "no filter" = ALL
// tenants in wsFilter below).
function resolveWorkspaceIds(activeWs: number | null): number[] {
  return activeWs ? [activeWs] : [-1];
}

/** Compose workspaceId filter — pattern giống dashboard::wsFilter. */
function wsFilter(ctx: Ctx): { workspaceId: { in: number[] } } | Record<string, never> {
  return ctx.workspaceIds.length ? { workspaceId: { in: ctx.workspaceIds } } : {};
}

async function buildContext(session: Session, opts: CockpitFetchOptions): Promise<Ctx> {
  // 🟥 PLAN §2 mục 8: dùng resolveActiveWorkspace(session), không readWorkspaceCookie
  // thô. Đọc cookie thô đã gây redirect loop /dashboard ↔ /limbo 09/08.
  // D464 (Block 2a): elevated also resolves through the membership-validated
  // resolveActiveWorkspace — no cross-tenant cookie bypass. No active ws (incl.
  // an elevated session with no membership) ⇒ MembershipInactiveError → 403/limbo.
  const active = await resolveActiveWorkspace(session);
  // Import lazy để tránh circular với dashboard/fetch-data.ts.
  if (!active) {
    const { MembershipInactiveError } = await import('../dashboard/fetch-data');
    throw new MembershipInactiveError();
  }
  const activeWs = active?.id ?? null;

  const { wsRole } = await getEffectiveRole(session);
  const role = coerceRole(wsRole);
  // §K6-β3-b · D170·D171 · CỬA 1 · wsId TỪ PHIÊN. Đọc Permission bảng cho
  // permKey 'commission' (D044 Metrics · STAFF_MASKED_KEYS 10 field ở
  // cockpit/mask.ts đều thuộc commission cluster). Thay hard-code
  // `role !== 'STAFF'` ⇒ Mastermind revoke commission ⇒ mất mask ngay.
  const moneyVisible = await hasPermission(session, 'commission');
  // §K6-β3-b-2 · D226 · permKey `totalBonus` gate — orthogonal với commission.
  const totalBonusVisible = await hasPermission(session, 'totalBonus');
  const viewMode = await getViewMode(session);
  const workspaceIds = resolveWorkspaceIds(activeWs);
  const accountsFilter = await visibleAccountsFilter(session);
  const range = resolveTimeframe(opts.timeframe);
  const viewModeCockpit: CockpitViewMode = opts.refId != null ? 'ref' : 'project';

  return {
    userId: session.sub,
    role,
    moneyVisible,
    totalBonusVisible,
    viewMode,
    activeWs,
    workspaceIds,
    accountsFilter,
    offerId: opts.offerId,
    refId: opts.refId,
    viewModeCockpit,
    timeframe: opts.timeframe,
    range,
  };
}

// 🟥 Bước 14 · CACHE KEY = 7 thành phần theo PLAN §4-PhaseC + prefix versioning.
//   Bump segment `c<N>` khi thêm chiều dữ liệu vào payload (nếu bỏ qua ⇒ 2
//   chế độ payload lẫn nhau ⇒ bug đúng lớp lỗi 4 vòng ở dashboard).
//   c1 → c2 (2026-08-11 · F1): thêm `moneyAxis` vào CockpitScope.
//   c2 → c3 (2026-08-12 · IA/N0): rename payload field header id → offerId.
//   c3 → c4 (2026-08-24 · §K6-β3-b-2 · D226): thêm segment `tb<0/1>` gate
//           `totalBonus` — bump BẮT BUỘC (khuôn `ta` HF-1 V4): user CÓ và
//           KHÔNG quyền dùng chung bucket ⇒ rò Total Bonus chéo.
function buildCacheKey(ctx: Ctx): string[] {
  return [
    'cockpit-c',
    'c4',
    `u${ctx.userId}`,
    `p${ctx.offerId}`,                               // (1) offerId (AffiliateOffer.id)
    `r${ctx.refId ?? 0}`,                            // (2) refId
    timeframeCacheKey(ctx.timeframe),                // (3) timeframe (chuỗi bounded)
    `role${ctx.role}`,                                // (4) role    `mv${ctx.moneyVisible ? 1 : 0}`,                 // (5) moneyVisible — L-2b tách bucket
    `tb${ctx.totalBonusVisible ? 1 : 0}`,            // (5b) totalBonusVisible — D226 tách bucket
    `w${ctx.activeWs ?? 0}`,                          // (6) workspace
    `vm${ctx.viewMode}-${ctx.viewModeCockpit}`,      // (7) viewMode (SYSTEM all/active + cockpit project/ref)
  ];
}

// ─── take-limit helper (F3 · 2026-08-11 · §HF-3 28/08) ────────────────────
//
// 🟥 §HF-3 DI DỜI: 3 hằng `LIMIT_*` cục bộ VÀ hàm `takeWithWarn` chuyển
// sang nhà chung `../query/*` (ARCH §5 · D148 THỪA KẾ). Dashboard cũng
// đọc cùng ba tài sản này → hai đường CẶP-ACCOUNT dùng CÙNG hằng
// `CAP_ACCOUNTS = 5000` + cùng warn (đóng bệnh vế 3 D211 · Q64).
// Nguồn duy nhất giờ ở `src/lib/query/caps.ts` + `take-with-warn.ts`.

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
  // §HF-3 (28/08) · Cột lưu netCostUsd (LPP ghi thẳng từ Billing Details
  // Google — nguồn Total Ads canon v2 · D31/K8a · dashboard :1147 đã đọc).
  // Trước HF-3 cockpit tự cộng 4 vế thành `deriveMetrics` → bản-thứ-hai
  // phép tính (D210 RULE-3). Payload/hiển thị nay đọc CỘT LƯU; chỉ số dẫn
  // xuất (roi/margin/accrualPL) vẫn qua 4-vế của deriveMetrics — seam ≤1e-6
  // đo prod (Q64 §9) là sai số làm tròn Decimal(18,6), không phải lệch nghĩa.
  netCostUsd: unknown;
  campaignsClicks: number | null;
  campaignsImpressions: number | null;
  topAds: string | null;
  affiliateOfferId: number | null;
  // 🟥 K-MONEY-GRAIN kỳ 4 M4 (2026-09-20 · D436 + D437) — RefLink →
  // Participation → Profile → owner join for the Profile Code + owner name
  // chip in AdsTab. All fields nullable; account may lack a refLink binding
  // (legacy pre-M2) or the refLink may point at a participation whose
  // profile has no owner set. See `refRows` builder for label resolution.
  refLink: {
    participation: {
      profile: {
        profileCode: string | null;
        owner: { name: string | null } | null;
      } | null;
    } | null;
  } | null;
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
  // §HF-3 (28/08) · CỘT LƯU netCost cùng dashboard :247 — vế 4 Q64 khép.
  netCostUsd: true,
  campaignsClicks: true,
  campaignsImpressions: true,
  topAds: true,
  affiliateOfferId: true,
  // K-MONEY-GRAIN kỳ 4 M4 · D436 owner-prefix semantic · join hop chain for
  // the AdsTab chip. Optional nested selects keep the projection shape stable
  // for accounts with no refLink binding.
  refLink: {
    select: {
      participation: {
        select: {
          profile: {
            select: {
              profileCode: true,
              owner: { select: { name: true } },
            },
          },
        },
      },
    },
  },
} as const;

/** Load AffiliateOffer + kiểm quyền workspace. Không tìm thấy → null (404 upstream). */
async function loadProject(ctx: Ctx) {
  return prisma.affiliateOffer.findFirst({
    where: {
      id: ctx.offerId,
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

async function loadRefsOfProject(ctx: Ctx, offerId: number) {
  return prisma.affiliateOffer.findMany({
    where: { parentOfferId: offerId },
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
  // §HF-3 · CAP_ACCOUNTS dùng chung với dashboard :263 + cockpit :731 (Q64 · D268).
  // D211 vế 1 (orderBy): {id:'asc'} sàn tất định — cùng khuôn queryTopProjects :735.
  return takeWithWarn<AccountRow>('loadCidsOfRefs', CAP_ACCOUNTS, (tx) =>
    tx.googleAdsAccount.findMany({
      where: {
        ...ctx.accountsFilter,
        affiliateOfferId: { in: refIds },
      },
      select: ACCOUNT_SELECT,
      orderBy: { id: 'asc' },
      take: CAP_ACCOUNTS,
    }),
  );
}

async function loadCommission(
  where: Prisma.CommissionEntryWhereInput,
): Promise<{ commAccrualUsd: number; commCashUsd: number }> {
  // 🟥 F1 (2026-08-11) — comm KÉO VỀ CÙNG TRỤC LUỸ KẾ với money.
  //
  // Bối cảnh: `GoogleAdsAccount.spendTotalUsd / paymentsTotalUsd / …` là
  // LUỸ KẾ TOÀN THỜI (khối S 35f2d2d chứng minh `CampaignDailyMetric` là
  // snapshot lặp ⇒ không có chiều ngày). Nếu comm lọc theo `ctx.range` thì
  // tử co theo khung, mẫu đứng im ⇒ 7 chỉ số trộn hai trục thời gian:
  // epc · marginPerClickAccrual · marginPerClickCash · roiAccrual · roiCash
  // · accrualPLUsd · cashPLUsd. Đúng ca §N6b — chọn "Hôm nay" ROI sụp,
  // "YTD" ROI phình.
  //
  // Không có preset "toàn thời" (timeframe.ts:7-28) ⇒ money LUÔN chéo với
  // comm-theo-kỳ. Cách trung thực nhất: kéo comm về luỹ kế toàn thời,
  // PHƠI `moneyAxis: 'cumulative'` ra `CockpitScope` để UI hiện nhãn
  // "luỹ kế toàn thời — không đổi theo khung ngày" cạnh nhóm chỉ số đó.
  //
  // 🟥 Nợ có địa chỉ: khi `AccountStatementPeriod.campaigns[]` có dữ liệu
  // (đo prod 11/08 = rỗng cả 3 kỳ, tháng 8 = 0.00), mở lại theo kỳ TẠI
  // ĐÂY và đổi `moneyAxis` sang 'period' — xem [[campaign-daily-metric-is-snapshot]].
  const rows = await takeWithWarn<{
    status: string;
    grossAmount: unknown;
    currency: string;
  }>('loadCommission', CAP_COMMISSION, (tx) =>
    tx.commissionEntry.findMany({
      where,
      select: {
        status: true,
        grossAmount: true,
        currency: true,
      },
      // §HF-3 · D211: take + orderBy tất định (không có khoá nghiệp vụ hiển
      // nhiên cho aggregate → sàn id).
      orderBy: { id: 'asc' },
      take: CAP_COMMISSION,
    }),
  );
  let commAccrualUsd = 0;
  let commCashUsd = 0;
  for (const r of rows) {
    // CommissionEntry không có per-row USD rate — chỉ đếm currency=USD
    // (đối xứng với dashboard::commissionRowUsd; doc-gap chung).
    if ((r.currency || '').toUpperCase() !== 'USD') continue;
    const gross = num(r.grossAmount);
    commAccrualUsd += gross;
    if (r.status === 'RECEIVED') commCashUsd += gross;
  }
  return { commAccrualUsd, commCashUsd };
}

// IA/N1b-1 (2026-08-12): scope subset — dùng chung cho cockpit (per-offer)
// và fetchWorkspaceSummary (per-workspace, không cần offerId). Cockpit pass
// `ctx` đầy đủ (satisfies pattern), summary pass object chỉ 2 field.
type Inv1Scope = { workspaceIds: number[]; accountsFilter: Prisma.GoogleAdsAccountWhereInput };

/** Bước 12 · Guard INV-1 → cờ trong payload. */
async function computeInv1Flag(scope: Inv1Scope): Promise<CockpitInv1Flag> {
  // 🟥 F2 (2026-08-11) — `violatingCids` RỖNG THEO CẤU TRÚC hiện tại:
  //   (i)  INNER JOIN `ao.id = a."affiliateOfferId"` đòi affiliateOfferId
  //        NOT NULL — nhưng backfill (`scripts/backfill-affiliate-offer-id.mjs`
  //        :39-41) để CID vi phạm INV-1 ở NULL ⇒ kẻ vi phạm KHÔNG lọt vào
  //        tập được xét.
  //   (ii) `Campaign.derivedRefCode` = 0/85 trên prod (đo 11/08 · theo
  //        thiết kế CampaignService.List — xem [[project-cockpit-a2-v3-shipped]]).
  // GIỮ field vì tương lai topAds recon có thể backfill derivedRefCode; khi
  // đó guard bắt ngay không cần code mới. Nhưng khối D BẮT BUỘC dùng
  // `unresolvedCids`/`unresolvedUsd` cho băng đỏ, KHÔNG dùng `violatingCids`
  // (số 0 ở đây là 0-cấu-trúc, không phải 0-thật). Nguồn thật INV-1 hiện
  // tại: `scripts/backfill-affiliate-offer-id.mjs` → `scripts/reports/inv1-violations-*.csv`.
  type Hit = { cid: string };
  const wsClause = scope.workspaceIds.length
    ? `AND ao."workspaceId" IN (${scope.workspaceIds.join(',')})`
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
  // §HF-3 · CAP_INV1_UNRESOLVED giữ RIÊNG (mục đích + tập nhỏ · P5 cấm đổi giá trị).
  const unresolved = await takeWithWarn<{
    cid: string;
    spendTotalUsd: unknown;
    otherCostUsd: unknown;
  }>('computeInv1Flag.unresolved', CAP_INV1_UNRESOLVED, (tx) =>
    tx.googleAdsAccount.findMany({
      where: {
        ...scope.accountsFilter,
        affiliateOfferId: null,
        topAds: { not: null },
      },
      select: { cid: true, spendTotalUsd: true, otherCostUsd: true },
      // §HF-3 · D211: take + orderBy tất định.
      orderBy: { id: 'asc' },
      take: CAP_INV1_UNRESOLVED,
    }),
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

// §HF-3 (28/08) · aggregateAccounts đã DỜI sang `./aggregate-accounts.mjs`
// (ARCH §5 sidecar · MASTER phán P1-(c)-REV). Import ở đầu file dùng cho
// `assemble` + `fetchWorkspaceSummaryUncached`; parity test import THẲNG từ
// `.mjs` (D281). File này KHÔNG còn re-export vì chưa có consumer ngoài
// hai path trên (YAGNI · ARCH §5 §7).

// ─── Payload assembly ────────────────────────────────────────────────────

async function assemble(ctx: Ctx): Promise<CockpitPayload> {
  const project = await loadProject(ctx);
  if (!project) {
    throw new Error(`COCKPIT_PROJECT_NOT_FOUND: id=${ctx.offerId}`);
  }

  const refs = await loadRefsOfProject(ctx, project.id);
  const refIds = refs.map((r) => r.id);

  // Nếu refId cụ thể, lọc còn 1 ref; nếu không, giữ toàn bộ ref của project.
  const targetRefIds = ctx.refId != null ? refIds.filter((id) => id === ctx.refId) : refIds;
  if (ctx.refId != null && targetRefIds.length === 0) {
    throw new Error(`COCKPIT_REF_NOT_IN_PROJECT: refId=${ctx.refId} offerId=${ctx.offerId}`);
  }

  const accountsAll = await loadCidsOfRefs(ctx, targetRefIds);

  // Comm theo project (Σ mọi ref con) — CommissionEntry FK về AffiliateOffer
  // ref-level, không phải project. Lấy union offerIds = refs + project (project
  // rất có thể không có CommissionEntry nào — safety).
  const commIds = ctx.refId != null ? [ctx.refId] : [project.id, ...refIds];
  const comm = commIds.length === 0
    ? { commAccrualUsd: 0, commCashUsd: 0 }
    : await loadCommission({ affiliateOfferId: { in: commIds } });

  const scope: CockpitScope = {
    offerId: project.id,
    refId: ctx.refId,
    viewMode: ctx.viewModeCockpit,
    timeframe: ctx.timeframe,
    range: ctx.range,
    role: ctx.role,
    moneyVisible: ctx.moneyVisible,
    // 🟥 F1 · comm hiện kéo về LUỸ KẾ TOÀN THỜI (loadCommissionForOffers
    // không lọc theo `ctx.range`) ⇒ money + 7 chỉ số suy diễn không đổi
    // theo `timeframe`. Client MUST hiện nhãn giải thích. Khi mở lại theo
    // kỳ (AccountStatementPeriod.campaigns có dữ liệu), đổi sang 'period'.
    moneyAxis: 'cumulative',
  };

  // Ref-level rows — cần thiết cho panel drill-down của Phase D.
  const refRows: CockpitRefRow[] = refs
    .filter((r) => ctx.refId == null || r.id === ctx.refId)
    .map((r) => {
      const accs = accountsAll.filter((a) => a.affiliateOfferId === r.id);
      // Comm theo ref riêng — 1 query gộp sẽ nhanh hơn nhưng v1 cứ chia
      // theo ref (số ref/project thường ≤ 10). Cận trên KHÔNG mở rộng.
      const commRef = { commAccrualUsd: 0, commCashUsd: 0 }; // sẽ tính dưới
      const money = aggregateAccounts(accs, commRef, { totalBonusVisible: ctx.totalBonusVisible });
      // K-MONEY-GRAIN kỳ 4 M4 · D436 owner-prefix — first account with a
      // full refLink→participation→profile chain wins the label. In practice
      // every account under a single ref should share the same profile, so
      // this reduces to "any" rather than "pick canonical"; the nullable
      // fall-through preserves legacy pre-M2 rows (refLink unset).
      const firstProfile = accs
        .map((a) => a.refLink?.participation?.profile)
        .find((p): p is NonNullable<typeof p> => p != null);
      const profileCode = firstProfile?.profileCode ?? null;
      const ownerName = firstProfile?.owner?.name ?? null;
      return {
        refId: r.id,
        refCode: r.refCode,
        landingDomain: r.landingDomain,
        offerName: r.offerName,
        cidCount: accs.length,
        profileCode,
        ownerName,
        ...money,
      };
    });

  // CID-level rows.
  const cidRows: CockpitCidRow[] = accountsAll.map((a) => {
    const singleAcc = [a];
    // v1 · Comm theo CID chưa tách nổi vì CommissionEntry chỉ có refId — chỉ
    // gán khi có matchedCid (chưa xử ở đây). Trả 0 để không thổi phồng số
    // riêng CID; totals ở header đã đúng.
    const money = aggregateAccounts(singleAcc, { commAccrualUsd: 0, commCashUsd: 0 }, { totalBonusVisible: ctx.totalBonusVisible });
    return {
      cid: a.cid,
      currency: a.currency,
      computedStatus: a.computedStatus,
      status: a.status,
      loginEmailMasked: maskLoginEmail(
        a.loginEmail?.loginEmail ?? null,
        ctx.role === 'STAFF',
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
    const money = aggregateAccounts(accs, comm, { totalBonusVisible: ctx.totalBonusVisible });
    // K-MONEY-GRAIN kỳ 4 M4 · D436 owner-prefix · header parity với refRows.
    const firstProfile = accs
      .map((a) => a.refLink?.participation?.profile)
      .find((p): p is NonNullable<typeof p> => p != null);
    header = {
      refId: target.id,
      refCode: target.refCode,
      landingDomain: target.landingDomain,
      offerName: target.offerName,
      cidCount: accs.length,
      profileCode: firstProfile?.profileCode ?? null,
      ownerName: firstProfile?.owner?.name ?? null,
      ...money,
    };
  } else {
    // Header là project — cộng tất cả CIDs của mọi ref con + comm gộp.
    const money = aggregateAccounts(accountsAll, comm, { totalBonusVisible: ctx.totalBonusVisible });
    header = {
      offerId: project.id,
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
  // STAFF nhận nguyên payload ⇒ tái tạo doanh thu bằng phép toán.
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

// ─── IA/N1b-1 · Workspace summary ────────────────────────────────────────
//
// Dùng cho summary strip đầu `/affiliate-offers` (D19 · KT/K2b đổi tên). Đọc cùng nguồn INV-1 với
// cockpit (computeInv1Flag) — chống lệch số. Aggregate TOÀN CID thấy được
// trong workspace, comm gộp mọi offer trong workspace.
//
// 🟥 KHÔNG tái dùng buildContext/fetchCockpitData vì chúng đòi offerId cụ thể
// (assemble throw COCKPIT_PROJECT_NOT_FOUND). Ở đây resolve subset context.

export type WorkspaceSummary = {
  moneyVisible: boolean;
  // D208 · HF-1 (23/08) · V1 · aggregate MỌI CID visible trong workspace ⇒
  // grain per-workspace (khác `CockpitMoneyRow.netCostOfferUsd` là per-offer).
  netCostWorkspaceUsd: number;
  totalPayUsd: number;
  netCostUsd: number;
  commAccrualUsd: number;
  commCashUsd: number;
  unresolvedCids: string[];
  unresolvedUsd: number;
};

async function buildSummaryScope(session: Session): Promise<{
  userId: number;
  role: CockpitRole;
  moneyVisible: boolean;
  totalBonusVisible: boolean;
  workspaceIds: number[];
  accountsFilter: Prisma.GoogleAdsAccountWhereInput;
}> {
  // D464 (Block 2a): elevated also resolves through the membership-validated
  // resolveActiveWorkspace — no cross-tenant cookie bypass.
  const active = await resolveActiveWorkspace(session);
  if (!active) {
    const { MembershipInactiveError } = await import('../dashboard/fetch-data');
    throw new MembershipInactiveError();
  }
  const activeWs = active?.id ?? null;
  const { wsRole } = await getEffectiveRole(session);
  const role = coerceRole(wsRole);
  // §K6-β3-b · D170·D171 · CỬA 1 · cùng permKey 'commission' như buildContext
  // (đối xứng · workspace summary path).
  const moneyVisible = await hasPermission(session, 'commission');
  // §K6-β3-b-2 · D226 · đối xứng với buildContext (aggregateAccounts đòi tham
  // số theo tim, dù WorkspaceSummary không xuất totalBonusUsd).
  const totalBonusVisible = await hasPermission(session, 'totalBonus');
  const viewMode = await getViewMode(session);
  const workspaceIds = resolveWorkspaceIds(activeWs);
  const accountsFilter = await visibleAccountsFilter(session);
  return { userId: session.sub, role, moneyVisible, totalBonusVisible, workspaceIds, accountsFilter };
}

async function fetchWorkspaceSummaryUncached(scope: {
  moneyVisible: boolean;
  totalBonusVisible: boolean;
  workspaceIds: number[];
  accountsFilter: Prisma.GoogleAdsAccountWhereInput;
}): Promise<WorkspaceSummary> {
  // §HF-3 (28/08) · CAP_ACCOUNTS dùng chung với dashboard :263 + cockpit
  // loadCidsOfRefs (Q64 · D268 gỡ mốc kích hoạt). Đường CẶP-ACCOUNT: hai
  // đường workspace-scope KHỚP hằng + KHỚP warn (đóng bệnh vế 3 D211).
  // Comment cũ tại đây (nói "dùng LIMIT_INV1_UNRESOLVED tăng lên") nói dối
  // về dòng ngay dưới nó — thay bằng dòng thực về vai trò của cap chung.
  const accs = await takeWithWarn<AccountRow>('workspaceSummary.cids', CAP_ACCOUNTS, (tx) =>
    tx.googleAdsAccount.findMany({
      where: scope.accountsFilter,
      select: ACCOUNT_SELECT,
      orderBy: { id: 'asc' }, // D211 vế 1: take + orderBy tất định.
      take: CAP_ACCOUNTS,
    }),
  );

  // Comm gộp mọi offer trong workspace (không lọc theo offerId).
  // 🟥 Relation name là `offer` (không phải `affiliateOffer`) — schema.prisma:1233.
  const comm = scope.workspaceIds.length === 0
    ? { commAccrualUsd: 0, commCashUsd: 0 }
    : await loadCommission({
        offer: { workspaceId: { in: scope.workspaceIds } },
      });

  const money = aggregateAccounts(accs, comm, { totalBonusVisible: scope.totalBonusVisible });

  const inv1 = await computeInv1Flag({
    workspaceIds: scope.workspaceIds,
    accountsFilter: scope.accountsFilter,
  });

  const summary: WorkspaceSummary = {
    moneyVisible: scope.moneyVisible,
    // HF-1 (Lát 1 + Lát 3) · §HF-3 (28/08): LHS grain per-workspace (D208
    // aggregate mọi CID visible) · RHS `money.netCostOfferUsd` — sau HF-3
    // giá trị của nó là `netCostUsdStored` (Σ cột lưu) trong path này (không
    // còn "per-offer helper reuse" theo nghĩa 4-vế). WorkspaceSummary path
    // aggregate MỌI account của workspace ⇒ về số bằng dashboard :1147.
    netCostWorkspaceUsd: money.netCostOfferUsd,
    totalPayUsd: money.totalPayUsd,
    netCostUsd: money.netCostUsd,
    commAccrualUsd: money.commAccrualUsd ?? 0,
    commCashUsd: money.commCashUsd ?? 0,
    unresolvedCids: inv1.unresolvedCids,
    unresolvedUsd: inv1.unresolvedUsd,
  };

  // Mask cột doanh thu cho STAFF (L-2c) — cùng luật với cockpit, ở đây
  // mask thủ công vì WorkspaceSummary không đi qua maskPayload.
  if (!scope.moneyVisible) {
    return {
      ...summary,
      totalPayUsd: 0,
      commAccrualUsd: 0,
      commCashUsd: 0,
    };
  }
  return summary;
}

export async function fetchWorkspaceSummary(session: Session): Promise<WorkspaceSummary> {
  const scope = await buildSummaryScope(session);
  const key = [
    'workspace-summary',
    's1',
    `u${scope.userId}`,
    `w${scope.workspaceIds.join('-') || '0'}`,
    `role${scope.role}`,
    `mv${scope.moneyVisible ? 1 : 0}`,
  ];
  const cached = unstable_cache(
    () => fetchWorkspaceSummaryUncached({
      moneyVisible: scope.moneyVisible,
      totalBonusVisible: scope.totalBonusVisible,
      workspaceIds: scope.workspaceIds,
      accountsFilter: scope.accountsFilter,
    }),
    key,
    {
      revalidate: 300,
      tags: [DASHBOARD_V1_BROAD_TAG, dashboardV1UserTag(scope.userId)],
    },
  );
  return cached();
}
