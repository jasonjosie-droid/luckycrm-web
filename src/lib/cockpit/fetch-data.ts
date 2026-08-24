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
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../db';
import { getEffectiveRole, type Session } from '../auth';
import { hasPermission } from '../permissions/server';
import { resolveActiveWorkspace } from '../workspace';
import { getViewMode, type ViewMode } from '../view-mode';
import { getSystemRootWorkspaceId } from '../lpp-auth';
import { visibleAccountsFilter } from '../access';
import { num } from '../dashboard/compute-metrics';
import { withTimeoutFallback } from '../dashboard/query-timeout';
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
  // §K6-β3-b · D170·D171 · CỬA 1 · wsId TỪ PHIÊN. Đọc Permission bảng cho
  // permKey 'commission' (D044 Metrics · STAFF_MASKED_KEYS 10 field ở
  // cockpit/mask.ts đều thuộc commission cluster). Thay hard-code
  // `role !== 'STAFF'` ⇒ Mastermind revoke commission ⇒ mất mask ngay.
  const moneyVisible = await hasPermission(session, 'commission');
  // §K6-β3-b-2 · D226 · permKey `totalBonus` gate — orthogonal với commission.
  const totalBonusVisible = await hasPermission(session, 'totalBonus');
  const viewMode = await getViewMode(session);
  const workspaceIds = await resolveWorkspaceIds(session, viewMode, activeWs);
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

// ─── take-limit helper (F3 · 2026-08-11) ─────────────────────────────────
//
// 🟥 Trước F3, ba call-site đều `take: <literal>` mà KHÔNG cảnh báo khi chạm
// trần → cắt âm thầm (ca `take: 500` là câu đếm $13.87 mà DoD Cockpit A2
// đối chiếu ⇒ nếu chạm trần thì con số verify sai lệch không ai biết).
// Commit `034d1f9` từng lập luật "chạm trần thì console.warn" nhưng chỉ áp
// 1 chỗ ở `dashboard/queryTopProjects` — chép sang đây thành 3 bản là mở
// cửa cho drift ([[second-copy-always-drifts]]). Helper ép 1 nguồn.
//
// Constants ở đây là NGUỒN DUY NHẤT — Prisma `take:` và guard cùng đọc.

const LIMIT_CIDS_OF_REFS = 5000;
const LIMIT_COMMISSION = 10_000;
const LIMIT_INV1_UNRESOLVED = 500;

type TxClient = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

/**
 * Chạy findMany với timeout + cảnh báo khi kết quả CHẠM TRẦN `take`.
 *
 * 🟥 So sánh `rows.length >= limit` (không `===`) — Prisma đôi khi trả về
 * đúng `take` items khi có sẵn đúng số đó, nhưng nếu >= thì chắc chắn đã
 * cắt. Cảnh báo là dấu hiệu "cần tăng `take` hoặc paginate", KHÔNG phải
 * lỗi runtime — nên `console.warn`, không throw (giữ dashboard render).
 */
async function takeWithWarn<T>(
  label: string,
  limit: number,
  fetch: (tx: TxClient) => Promise<T[]>,
): Promise<T[]> {
  const rows = await withTimeoutFallback(fetch, [] as T[]);
  if (rows.length >= limit) {
    console.warn(
      `[cockpit/${label}] rows.length=${rows.length} >= take limit ${limit} — có thể cắt âm thầm, cân nhắc tăng take hoặc paginate`,
    );
  }
  return rows;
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
  return takeWithWarn<AccountRow>('loadCidsOfRefs', LIMIT_CIDS_OF_REFS, (tx) =>
    tx.googleAdsAccount.findMany({
      where: {
        ...ctx.accountsFilter,
        affiliateOfferId: { in: refIds },
      },
      select: ACCOUNT_SELECT,
      take: LIMIT_CIDS_OF_REFS,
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
  }>('loadCommission', LIMIT_COMMISSION, (tx) =>
    tx.commissionEntry.findMany({
      where,
      select: {
        status: true,
        grossAmount: true,
        currency: true,
      },
      take: LIMIT_COMMISSION,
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
  const unresolved = await takeWithWarn<{
    cid: string;
    spendTotalUsd: unknown;
    otherCostUsd: unknown;
  }>('computeInv1Flag.unresolved', LIMIT_INV1_UNRESOLVED, (tx) =>
    tx.googleAdsAccount.findMany({
      where: {
        ...scope.accountsFilter,
        affiliateOfferId: null,
        topAds: { not: null },
      },
      select: { cid: true, spendTotalUsd: true, otherCostUsd: true },
      take: LIMIT_INV1_UNRESOLVED,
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

/** Cộng CIDs → MoneyRow theo hệ USD frozen (không tính lại tỷ giá).
 * §K6-β3-b-2 · D226 · `totalBonusVisible` gate cho field `totalBonusUsd`
 * tại chính điểm build MoneyRow (embed site level dữ liệu — hàm này ĐƯỢC
 * gọi ở mọi loại hàng: header/ref/cid). Truyền BOOLEAN thay vì hasPermission
 * (RULE-3 hàm thuần không đọc session; caller đã tính 1 lần ở buildContext).
 */
function aggregateAccounts(
  accs: AccountRow[],
  comm: { commAccrualUsd: number; commCashUsd: number },
  gates: { totalBonusVisible: boolean },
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
  const cpcAdsUsd = clicks > 0 ? derived.netCostOfferUsd / clicks : null;
  const cpcPayUsd = clicks > 0 ? derived.totalPayUsd / clicks : null;
  return {
    netCostOfferUsd: derived.netCostOfferUsd,
    totalPayUsd: derived.totalPayUsd,
    netCostUsd: derived.netCostUsd,
    // D218 · HF-BONUS-SURFACE — Total Bonus derived từ MỘT nguồn (formulas.mjs
    // bonusFromAmounts). §K6-β3-b-2 · D226 — gate `totalBonus` tại embed site.
    // null = không quyền (phân biệt với âm=prepaid dư D217). UI ở
    // OfferCockpitView.tsx kẹp cả hai: null → '—', âm → '—'.
    totalBonusUsd: gates.totalBonusVisible ? derived.totalBonusUsd : null,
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
    // 🟥 W18 fix (2026-08-11) — phơi 2 cấu phần chi phí ra payload để UI hiện
    // số THẬT thay biểu thức tự chế. Cùng maskPayload/STAFF_MASKED_KEYS — xem
    // mask.ts + types.ts nhóm 3.
    feesTotalUsd,
    adjustmentTotalUsd,
  };
}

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
  const active = session.isSystem ? null : await resolveActiveWorkspace(session);
  if (!session.isSystem && !active) {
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
  const workspaceIds = await resolveWorkspaceIds(session, viewMode, activeWs);
  const accountsFilter = await visibleAccountsFilter(session);
  return { userId: session.sub, role, moneyVisible, totalBonusVisible, workspaceIds, accountsFilter };
}

async function fetchWorkspaceSummaryUncached(scope: {
  moneyVisible: boolean;
  totalBonusVisible: boolean;
  workspaceIds: number[];
  accountsFilter: Prisma.GoogleAdsAccountWhereInput;
}): Promise<WorkspaceSummary> {
  // Load tất cả CID thấy được trong workspace scope (đã bao workspace + role
  // filter qua visibleAccountsFilter). Không dùng LIMIT_CIDS_OF_REFS vì
  // ở đây không lọc theo ref — dùng cùng trần LIMIT_INV1_UNRESOLVED tăng lên.
  const accs = await takeWithWarn<AccountRow>('workspaceSummary.cids', LIMIT_CIDS_OF_REFS, (tx) =>
    tx.googleAdsAccount.findMany({
      where: scope.accountsFilter,
      select: ACCOUNT_SELECT,
      take: LIMIT_CIDS_OF_REFS,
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
    // HF-1 (Lát 1 + Lát 3): LHS grain per-workspace (D208 aggregate mọi CID visible)
    // · RHS `money.netCostOfferUsd` (per-offer helper reuse) — cùng số netCost,
    // chỉ khác grain scope. WorkspaceSummary path aggregate MỌI account của
    // workspace ⇒ về mặt số bằng per-offer helper khi caller là workspaceSummary.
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
