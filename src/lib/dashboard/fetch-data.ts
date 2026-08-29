// Dashboard v1 Phase B · main aggregator (PLAN §6.B.1).
// Reveal-aware (RULE-1) · viewmode-aware (RULE-4) · membership-gated (RULE-12)
// · cached with per-user tag (RULE-8 · F4) · timeframe TZ VN (RULE-11)
// · per-query timeout wrapper (patch P15) · STAFF v1 scope (D17).
//
// All aggregate compute stays server-side (RULE-9). USD frozen (RULE-2) —
// dashboard reads `*Usd` fields, never fetches Wise live.

import { unstable_cache } from 'next/cache';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { getEffectiveRole, type Session } from '../auth';
import { hasPermission } from '../permissions/server';
import { resolveActiveWorkspace } from '../workspace';
import { getViewMode, type ViewMode } from '../view-mode';
import { getSystemRootWorkspaceId } from '../lpp-auth';
import { visibleAccountsFilter, visibleEmployeesFilter } from '../access';
import { computeRoiTerms, aggregateByGateway, num } from './compute-metrics';
import { computeBudgetFromNetCost } from './budget-terms.mjs';
import { moneyRisk } from '../money-risk';
// §HF-3 (28/08) · DI DỜI: query-timeout dời sang nhà chung src/lib/query/;
// takeWithWarn + hằng CAP_* mới ở cùng nhà (ARCH §5 · D148 THỪA KẾ).
import { withTimeoutFallback } from '../query/timeout';
import { takeWithWarn } from '../query/take-with-warn';
import {
  CAP_ACCOUNTS,
  CAP_COMMISSION,
  CAP_EXPENSES,
  CAP_ROLLUP,
  CAP_ROLLUP_BY_OFFER,
  CAP_STATEMENT_ROWS,
  CAP_EMPLOYEES,
  CAP_TASKS,
  CAP_ALERTS_TOP,
  CAP_NEW_PROJECTS,
  CAP_SYNC_LOG_ACTIVITY,
} from '../query/caps';
import {
  resolveTimeframe,
  previousRange,
  ymdVN,
  timeframeCacheKey,
  granularityOf,
  type TimeframeInput,
  type TimeframeRange,
  type TimeframeGranularity,
} from './timeframe';
// L-4 (2026-08-05, N2/N4) · earned-month accounting axis + PENDING/RECEIVED split.
import {
  earnedMonthOf,
  widenEntryDateRange,
  filterByEarnedMonth,
} from '../analytics/earned-month';
// R1 (2026-08-10) · commission → USD helpers tách ra module chung để rollup.ts
// cùng import. Trước R1: hàm inline ở đây, rollup.ts hard-code commissionUsd=0
// (mắt 4 đường ống rollup). Xem [[project-rollup-pipeline-broken]] +
// [[second-copy-always-drifts]] (lý do phải tách chứ không chép sang rollup).
import {
  commissionRowUsdWithCtx,
  commissionRowUsdReceivedWithCtx,
  commissionRowUsdPendingWithCtx,
} from '../analytics/commission-usd';
import { getCommissionUsdContext } from '../analytics/commission-usd-context';
import type { CommissionUsdCtx } from '../analytics/commission-usd-context-math.d.mts';
import {
  DASHBOARD_V1_BROAD_TAG,
  dashboardV1UserTag,
} from './cache-invalidator';
// §HF-2 · V1 helper · đọc SAO KÊ theo D232 · D244 · D227 · D228 · D251 · D253.
import {
  monthsFullyCovered,
  sumStatementsByKey,
  isAccountRunningMonth,
} from '../analytics/statement-period.mjs';
// §HF-2 · V6 helper · MỘT nguồn Σ 4 vế netCost (RULE-3).
import { computeNetCostNative } from '../billing-snapshot/dedupe.mjs';
import type {
  DashboardV1Payload,
  DashboardRole,
  DataHealth,
  GatewayBucket,
  MonthlyPLRow,
  ExpenseChip,
  SideTask,
  CidRiskRow,
  NewProjectRow,
  TeamActivityRow,
  TopProjectRow,
  TopProjectsMode,
  StrategyMatrixBlock,
} from './types';

export class MembershipInactiveError extends Error {
  constructor() {
    super('STAFFSHIP_INACTIVE');
    this.name = 'MembershipInactiveError';
  }
}

// Pre-resolved context passed into unstable_cache. Every field must be a
// serializable pure value — helpers that touch cookies (visibleAccountsFilter,
// visibleEmployeesFilter, getViewMode, resolveActiveWorkspace) run BEFORE the
// cached callback and their outputs are frozen into this Ctx. Reason: Next.js
// forbids `cookies()` inside `unstable_cache(...)` scope; violating that throws
// at runtime, not build time.
type Ctx = {
  userId: number;         // session.sub — needed for cache key + audit
  role: DashboardRole;
  // L-2b · money-visibility predicate resolved outside cache boundary from role.
  // STAFF = false; SYSTEM/FOUNDER/LEADER = true. Cache key incorporates this so
  // STAFF and LEADER cannot cross-hit each other's cache entry (defense in depth —
  // `role` already varies by DashboardRole, but keeping mv explicit makes L-3's
  // grant migration a one-line predicate change without cache-key surgery).
  moneyVisible: boolean;
  // HF-1 D207 vế ② (23/08) · γ TopProjects (adsSpendAccrual per-day per-offer)
  // phải qua permKey `totalAds` — chống quyền dối: Mastermind bỏ tick `totalAds`
  // của LEADER mà user vẫn thấy γ = vi phạm D062 + D202. Cache key MUST include
  // segment `ta<0/1>` (khuôn `mv`) — nếu quên bump user CÓ và KHÔNG quyền dùng
  // chung bucket ⇒ rò quyền chéo.
  totalAdsVisible: boolean;
  // §K6-β3-b-2 · D226 · permKey `expense` gate ExpenseChipsW13 tại embed site.
  // Cùng khuôn `ta` — cache key MUST include `ex<0/1>` (bump c7→c8) chống
  // rò w13_expense chéo.
  expenseVisible: boolean;
  viewMode: ViewMode;
  activeWs: number | null;
  workspaceIds: number[]; // for workspace-owned tables (Commission/Expense/Offer/Program)
  accountsFilter: Prisma.GoogleAdsAccountWhereInput; // pre-resolved · RULE-1
  employeesFilter: Prisma.EmployeeWhereInput;        // pre-resolved
  // B0.1 (2026-08-07 · timeframe v2) — TimeframeInput bao gồm cả custom
  // object; parseTimeframeParam trả TimeframeInput nên phải giữ nguyên đến
  // đây, không thu hẹp về string preset (mất range custom).
  timeframe: TimeframeInput;
  range: TimeframeRange;
  prev: TimeframeRange;
  granularity: TimeframeGranularity;
  // Phase D · cờ user tick "So với kỳ trước" (URL ?cmp=1). Khi true, assemble()
  // xuất field `compare` trong payload; khi false, field vắng mặt hoàn toàn.
  // ĐÃ vào cache key (buildCacheKey · segment `cmp<0/1>` + bump c5→c6) để 2 chế
  // độ có bucket riêng — nếu bỏ qua sẽ payload lẫn nhau (đúng lớp lỗi 4 vòng ở money).
  compare: boolean;
  tpMode: TopProjectsMode;
};

// K11 (D95): thang 3 bậc — dữ liệu prod đã UPDATE qua migration V8; coerceRole
// giờ chỉ hợp thức 4 giá trị hợp lệ + fallback STAFF cho lạ.
function coerceRole(raw: string | null): DashboardRole {
  if (raw === 'SYSTEM' || raw === 'FOUNDER' || raw === 'LEADER' || raw === 'STAFF') return raw;
  return 'STAFF';
}

async function resolveWorkspaceIds(session: Session, viewMode: ViewMode, activeWs: number | null): Promise<number[]> {
  if (session.isSystem) {
    if (viewMode === 'all') return []; // sentinel · empty means "no filter"
    const root = await getSystemRootWorkspaceId();
    return root ? [root] : [];
  }
  return activeWs ? [activeWs] : [];
}

// Compose a Prisma workspaceId filter for tables whose reveal semantics are
// workspace-owned (Commission/Expense/Offer/Program/DailyRollup*). Empty array
// (from SYSTEM viewmode='all') resolves to no scoping.
function wsFilter(ctx: Ctx): { workspaceId: { in: number[] } } | Record<string, never> {
  return ctx.workspaceIds.length ? { workspaceId: { in: ctx.workspaceIds } } : {};
}

async function buildContext(
  session: Session,
  timeframe: TimeframeInput,
  tpMode: TopProjectsMode,
  compare: boolean,
): Promise<Ctx> {
  // RULE-12 · membership gate. `access.ts::workspaceScopeFilter` already blocks
  // downstream reads for revoked users but we want an explicit 403 rather than
  // an all-zeros dashboard.
  //
  // FIX 2026-08-09 · redirect loop `/dashboard` ↔ `/limbo`. Trước fix, hàm
  // này đọc cookie thô và throw khi thiếu; layout dùng resolveActiveWorkspace
  // (fallback default membership) — bất đối xứng ⇒ dashboard đá /limbo ⇒
  // limbo thấy memberships>0 đá về /dashboard ⇒ vô hạn. Nguồn chân lý DUY
  // NHẤT giờ là resolveActiveWorkspace: chỉ trả null khi user thực sự không
  // có membership nào (đúng ý đồ gốc "403 tường minh khi bị thu hồi quyền").
  // Xem tests/workspace-resolution-parity.test.mjs — parity guard §5.
  const active = session.isSystem ? null : await resolveActiveWorkspace(session);
  if (!session.isSystem && !active) throw new MembershipInactiveError();
  const activeWs = active?.id ?? null;

  const { wsRole } = await getEffectiveRole(session);
  const role = coerceRole(wsRole);
  // §K6-β3-b · D170·D171 · CỬA 1 · wsId TỪ PHIÊN. Đọc Permission bảng cho
  // permKey 'commission' (D044 Metrics · cluster 10 field mask ở cockpit +
  // 4 field ở offers đều thuộc commission). Thay hard-code `role !== 'STAFF'`
  // ⇒ Mastermind revoke commission ⇒ mất mask ngay (β3-a foundation).
  const moneyVisible = await hasPermission(session, 'commission');
  // HF-1 D207 vế ② (23/08) · gate γ TopProjects (adsSpendAccrual per-day
  // per-offer · DailyRollupByOffer.costUsd) — chống quyền dối. Bucket cache
  // riêng qua `ta` segment ở buildCacheKey.
  const totalAdsVisible = await hasPermission(session, 'totalAds');
  // §K6-β3-b-2 · D226 · gate ExpenseChipsW13 (w13_expense). Bucket cache
  // riêng qua `ex` segment (bump c7→c8) — cùng khuôn `ta` HF-1 V4.
  const expenseVisible = await hasPermission(session, 'expense');
  const viewMode = await getViewMode(session);
  const workspaceIds = await resolveWorkspaceIds(session, viewMode, activeWs);

  // Pre-resolve reveal-aware filters here — they call cookies() internally.
  // Doing this outside the cache boundary keeps the cached function pure.
  const [accountsFilter, employeesFilter] = await Promise.all([
    visibleAccountsFilter(session),
    visibleEmployeesFilter(session),
  ]);

  const range = resolveTimeframe(timeframe);
  const prev = previousRange(range);
  const granularity = granularityOf(timeframe);

  return {
    userId: session.sub,
    role, moneyVisible, totalAdsVisible, expenseVisible, viewMode, activeWs, workspaceIds,
    accountsFilter, employeesFilter,
    timeframe, range, prev, granularity, compare, tpMode,
  };
}

function buildCacheKey(ctx: Ctx): string[] {
  return [
    'dashboard-v1',
    // c7 (2026-08-23 · HF-1 D207 vế ②) — bump từ c6 để invalidate bucket cũ
    // chưa phân biệt totalAds gate. Bỏ qua bump: user CÓ và KHÔNG quyền dùng
    // chung bucket ⇒ rò γ chéo (Mastermind bỏ tick `totalAds` mà cache HIT
    // trả bucket cũ vẫn có γ). Khuôn khớp `mv` segment (L-2b).
    // c8 (2026-08-24 · §K6-β3-b-2 · D226) — bump từ c7 để invalidate bucket
    // cũ chưa phân biệt expense gate. Cùng khuôn `ta` — quên bump ⇒ rò
    // w13_expense chéo.
    'c8',
    `u${ctx.userId}`,
    `r${ctx.role}`,
    `mv${ctx.moneyVisible ? 1 : 0}`, // L-2b · isolate STAFF vs LEADER cache buckets
    `ta${ctx.totalAdsVisible ? 1 : 0}`, // HF-1 D207 vế ② · gate γ TopProjects
    `ex${ctx.expenseVisible ? 1 : 0}`, // §K6-β3-b-2 · D226 · gate w13_expense
    `w${ctx.activeWs ?? 0}`,
    `vm${ctx.viewMode}`,
    // Custom range dùng key `tfC:<from>_<to>` (bounded ≤ 366×366 buckets/user);
    // preset dùng `tf<preset>`. Naive `tf${ctx.timeframe}` với object → '[object Object]'.
    timeframeCacheKey(ctx.timeframe),
    `g${ctx.granularity}`, // DAY/PERIOD tách bucket (badge granularity ảnh hưởng payload)
    `cmp${ctx.compare ? 1 : 0}`, // Phase D · tách bucket theo cờ so-sánh
    `tp${ctx.tpMode}`,
  ];
}

// ─── Widget query slices ─────────────────────────────────────────────────

async function queryVisibleAccounts(ctx: Ctx) {
  // §HF-3 (28/08) · CẶP ACCOUNT: dùng CAP_ACCOUNTS chung với cockpit
  // `loadCidsOfRefs` + `fetchWorkspaceSummary` (trước HF-3 gõ cứng 500 lệch
  // 10 lần trần cockpit 5000 · Q64 · D268 gỡ mốc). Bọc takeWithWarn để dashboard
  // cũng cảnh báo chạm trần (đóng bệnh vế 3 D211).
  return takeWithWarn<{
    id: number; cid: string; currency: string | null;
    computedStatus: string | null; status: string | null;
    workspaceId: number | null;
    loginEmail: { loginEmail: string } | null;
    balanceAmount: unknown; balanceAmountUsd: unknown;
    paymentsTotalUsd: unknown; spendTotalUsd: unknown; netCostUsd: unknown;
    taxAmountUsd: unknown; feeAmountUsd: unknown; feesTotalUsd: unknown;
    otherCostUsd: unknown;
    adjustmentTotalUsd: unknown;
  }>('queryVisibleAccounts', CAP_ACCOUNTS, (tx) =>
    tx.googleAdsAccount.findMany({
      where: ctx.accountsFilter,
      select: {
        id: true, cid: true, currency: true, computedStatus: true, status: true,
        workspaceId: true,
        loginEmail: { select: { loginEmail: true } },
        balanceAmount: true, balanceAmountUsd: true,
        paymentsTotalUsd: true, spendTotalUsd: true, netCostUsd: true,
        // CANON §4 · taxAmount/feeAmount currently 100% NULL in prod because
        // server hasn't mapped feesBreakdown → tax/fee yet (PLAN §3.1b).
        // feesTotalUsd is the ONLY tax+fee source until that lands.
        taxAmountUsd: true, feeAmountUsd: true, feesTotalUsd: true,
        // money/B2 (2026-08-06 · CANON §4) — otherCostUsd = root[9] frozen USD.
        // Total Ads GỘP spendTotalUsd + otherCostUsd (Jason chốt). CID 462 kỳ
        // 2025-10: bỏ root[9] ra thì Total Ads = 0 trong khi netCost = 41.9tr ₫.
        otherCostUsd: true,
        // money/C1 (2026-08-06 · CANON §2) — adjustmentTotalUsd thường ÂM
        // (Overdelivery/Overrun) → cộng vào netCost giảm chi phí, ROI dồn tích
        // tăng. Trước C1: netCost = totalAds + taxFee THIẾU adjustment ⇒ mọi
        // tính toán hạ nguồn (unpaid fallback + budget + ROI accrual) lệch đúng
        // bằng adj.
        adjustmentTotalUsd: true,
      },
      // §HF-3 · D211 vế 1: take + orderBy tất định. Khuôn `{id:'asc'}` cùng
      // cockpit + queryTopProjects :735.
      orderBy: { id: 'asc' },
      take: CAP_ACCOUNTS,
    }),
  );
}

type VisibleAcc = Awaited<ReturnType<typeof queryVisibleAccounts>>[number];

function sumUsdBucket(
  accs: VisibleAcc[],
  key: 'paymentsTotalUsd' | 'spendTotalUsd' | 'taxAmountUsd' | 'feeAmountUsd' | 'feesTotalUsd' | 'otherCostUsd' | 'adjustmentTotalUsd',
): number {
  return accs.reduce((s, a) => s + num(a[key]), 0);
}

async function queryCommissionForPeriod(ctx: Ctx, range: TimeframeRange, visibleCids: string[] | null) {
  const fromYmd = ymdVN(new Date(range.from));
  const toYmd = ymdVN(new Date(range.to));
  // N2 axis · widen entryDate WHERE so fallback-derived earnedMonth rows survive;
  // JS post-filter tightens back to canonical earnedMonth range.
  const wide = widenEntryDateRange(fromYmd, toYmd);
  const fromYm = fromYmd.slice(0, 7);
  const toYm = toYmd.slice(0, 7);
  // §HF-3 · CAP_COMMISSION + orderBy tất định + warn (D211 · D203).
  const rows = await takeWithWarn<{
    entryDate: string;
    earnedMonth: string | null;
    status: string;
    grossAmount: unknown;
    currency: string;
    gatewayType: string | null;
    gatewayFee: unknown;
    gatewayFeeUsd: unknown;
    currencyId: number | null;
    saleRateVnd: unknown;
    soldAt: Date | null;
  }>('queryCommissionForPeriod', CAP_COMMISSION, (tx) =>
    tx.commissionEntry.findMany({
      where: {
        ...wsFilter(ctx),
        entryDate: { gte: wide.from, lte: wide.to },
        ...(visibleCids ? { OR: [{ matchedCid: { in: visibleCids } }, { matchedCid: null }] } : {}),
      },
      select: {
        entryDate: true, earnedMonth: true, status: true,
        grossAmount: true, currency: true, gatewayType: true, gatewayFee: true, gatewayFeeUsd: true,
        // K3b V5 · 3 field mới cho ctx-path — không rớt dòng non-USD.
        currencyId: true, saleRateVnd: true, soldAt: true,
      },
      // §HF-3 · D211: khoá nghiệp vụ entryDate + tie-break id (kỳ trải nhiều
      // ngày → order theo ngày trước; tie-break bảo tất định).
      orderBy: [{ entryDate: 'asc' }, { id: 'asc' }],
      take: CAP_COMMISSION,
    }),
  );
  return filterByEarnedMonth(rows, fromYm, toYm);
}

type CommissionRow = Awaited<ReturnType<typeof queryCommissionForPeriod>>[number];

// R1 (2026-08-10) · commissionRowUsd/Received/Pending đã CHUYỂN sang
// `../analytics/commission-usd` (module chung với rollup.ts). KHÔNG khai lại
// ở đây — luật [[second-copy-always-drifts]]. Import ở đầu file.

// Data-health signal (DR6 · 2026-08-04): row counts as "non-USD unconverted"
// when it has no gatewayFeeUsd counterpart AND currency is not USD — i.e.
// its grossAmount contributes 0 to commissionUsd. UI uses this to render
// an empty-state chip instead of a bare "$0" that reads like a bug.
// Giữ trong file này (dashboard-specific, rollup không cần) — không mở rộng
// module commission-usd trước khi có consumer thứ hai.
function isCommissionNonUsd(r: CommissionRow): boolean {
  return (r.currency || '').toUpperCase() !== 'USD' && r.gatewayFeeUsd == null;
}
function gatewayFeeUsd(r: CommissionRow): number {
  if (r.gatewayFeeUsd != null) return num(r.gatewayFeeUsd);
  if ((r.currency || '').toUpperCase() === 'USD' && r.gatewayFee != null) return num(r.gatewayFee);
  return 0;
}

async function queryExpenseTotals(ctx: Ctx, range: TimeframeRange) {
  const fromYmd = ymdVN(new Date(range.from));
  const toYmd = ymdVN(new Date(range.to));
  // §HF-3 · CAP_EXPENSES + orderBy [date, id] + warn (D211 · D203).
  return takeWithWarn<{
    amount: unknown; amountUsd: unknown; currency: string; category: string;
  }>('queryExpenseTotals', CAP_EXPENSES, (tx) =>
    tx.expense.findMany({
      where: { ...wsFilter(ctx), date: { gte: fromYmd, lte: toYmd } },
      select: { amount: true, amountUsd: true, currency: true, category: true },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      take: CAP_EXPENSES,
    }),
  );
}

type ExpenseRow = Awaited<ReturnType<typeof queryExpenseTotals>>[number];

function expenseRowUsd(r: ExpenseRow): number {
  if (r.amountUsd != null) return num(r.amountUsd);
  if ((r.currency || '').toUpperCase() === 'USD') return num(r.amount);
  return 0;
}
// Mirror of isCommissionNonUsd for Expense (DR6).
function isExpenseNonUsd(r: ExpenseRow): boolean {
  return r.amountUsd == null && (r.currency || '').toUpperCase() !== 'USD';
}

async function queryAlertsSummary(visibleCids: string[] | null) {
  const cidFilter = visibleCids ? { relatedCid: { in: visibleCids } } : {};
  type GroupRow = { severity: string; _count: { _all: number } };
  const [grouped, top] = await Promise.all([
    withTimeoutFallback<GroupRow[]>(
      async (tx) => {
        const rows = await tx.alert.groupBy({
          by: ['severity'],
          where: { status: 'OPEN', ...cidFilter },
          _count: { _all: true },
        });
        return rows as unknown as GroupRow[];
      },
      [],
    ),
    // §HF-3 · CAP_ALERTS_TOP + orderBy tất định (thêm tie-break id).
    takeWithWarn<{ id: number; relatedCid: string | null; title: string; message: string | null; severity: string }>(
      'queryAlertsSummary.top', CAP_ALERTS_TOP, (tx) =>
      tx.alert.findMany({
        where: { status: 'OPEN', ...cidFilter },
        select: { id: true, relatedCid: true, title: true, message: true, severity: true },
        orderBy: [{ severity: 'asc' }, { lastSeenAt: 'desc' }, { id: 'asc' }],
        take: CAP_ALERTS_TOP,
      }),
    ),
  ]);
  return { grouped, top };
}

async function querySideTasks(ctx: Ctx) {
  // §HF-3 · CAP_EMPLOYEES + orderBy tất định + warn (D211 · D203).
  const empIds = await takeWithWarn<{ id: number; name: string }>(
    'querySideTasks.employees', CAP_EMPLOYEES, (tx) =>
      tx.employee.findMany({
        where: ctx.employeesFilter,
        select: { id: true, name: true },
        orderBy: { id: 'asc' },
        take: CAP_EMPLOYEES,
      }),
  );
  if (empIds.length === 0) return [] as SideTask[];
  const idMap = new Map(empIds.map((e) => [e.id, e.name]));
  // §HF-3 · CAP_TASKS + warn (orderBy đã có sẵn priority/dueDate — thêm
  // tie-break id để tuyệt đối tất định khi cùng priority+dueDate).
  const tasks = await takeWithWarn<{
    id: number; title: string; priority: string;
    assignedEmployeeId: number | null; dueDate: string | null; status: string;
  }>('querySideTasks.tasks', CAP_TASKS, (tx) =>
    tx.task.findMany({
      where: {
        assignedEmployeeId: { in: empIds.map((e) => e.id) },
        status: { not: 'DONE' },
      },
      select: { id: true, title: true, priority: true, assignedEmployeeId: true, dueDate: true, status: true },
      orderBy: [{ priority: 'asc' }, { dueDate: 'asc' }, { id: 'asc' }],
      take: CAP_TASKS,
    }),
  );
  return tasks.map<SideTask>((t) => ({
    id: t.id,
    title: t.title,
    priority: t.priority === 'HIGH' ? 'HIGH' : t.priority === 'LOW' ? 'LOW' : 'MED',
    assigneeName: idMap.get(t.assignedEmployeeId ?? -1) ?? '',
    dueAt: t.dueDate,
    done: t.status === 'DONE',
  }));
}

function maskEmail(email: string | null | undefined, role: DashboardRole): string {
  if (!email) return '';
  if (role !== 'STAFF') return email;
  // D17 · STAFF sees loginEmail masked (`s*****01@gmail.com`)
  const [local, domain] = email.split('@');
  if (!domain) return '••••••';
  const head = local.slice(0, 1);
  const tail = local.slice(-2);
  return `${head}${'*'.repeat(Math.max(3, local.length - 3))}${tail}@${domain}`;
}

function riskAccounts(accs: VisibleAcc[], role: DashboardRole): CidRiskRow[] {
  // W12 widget dashboard sidebar — chỉ 8 slot, phải ưu tiên top-priority.
  // CID-risk PAGE (/cid-risk) là hàng đợi quản lý riêng — trang đó phải hiện
  // đủ 35 DEACTIVE để nhân viên xử lý; W12 thì KHÔNG.
  //
  // FIX-C1 (2026-08-06 · post-review khối C):
  //   - LỖI 1 (W12 ngập): 35 DEACTIVE prod đều balanceUsd = 0 chính xác.
  //     Trước fix: DEACTIVE + PAYMENT_ISSUE cùng rank 1, comparator phụ sort
  //     balanceUsd ASC ⇒ 35 số 0 chiếm 8 slot, CID PAYMENT_ISSUE duy nhất
  //     (đẻ 4 alert CRITICAL) biến mất. Rank tách 5 bậc + lọc DEACTIVE bal=0.
  //   - LỖI 2 (nhánh low-balance code chết): trước dùng `status === 'ACTIVE'`
  //     nhưng `computeAccountStatus` không bao giờ trả 'ACTIVE' (nó trả 'OK')
  //     ⇒ nhánh chết 100%. Sau M2 (2026-08-07) nhánh money-risk dùng moneyRisk()
  //     bỏ hẳn ràng buộc status — CID nào đủ điều kiện tiền đều vào bất kể status.
  //
  // M2 (2026-08-07 · money-backlog D6): vế low-balance chuyển sang moneyRisk()
  // — nguồn ngưỡng DUY NHẤT dùng chung với /cid-risk. Xoá số 5 (chỉ bắt bal
  // dương < $5, bỏ sót prepay còn dư sắp cạn + postpay nợ cao). Ngưỡng mới
  // đối xứng theo DẤU balance: prepay bal ∈ (-20, 0) warn · postpay bal > +75 danger.
  const dangerStatus = new Set(['LIMITED', 'SUSPENDED', 'CANCELLED', 'PAUSED', 'LOW_BAL', 'DEACTIVE', 'PAYMENT_ISSUE']);
  const pick: CidRiskRow[] = [];
  for (const a of accs) {
    const status = a.computedStatus || a.status || '';
    const balanceUsd = a.balanceAmountUsd != null ? num(a.balanceAmountUsd) : null;
    const risk = moneyRisk(balanceUsd);
    // Bắn khi: status nguy hiểm HOẶC moneyRisk trả về warn/danger.
    const flag = dangerStatus.has(status) || risk !== null;
    if (!flag) continue;
    // FIX-C1 · DEACTIVE đã tất toán (balanceUsd === 0 CHÍNH XÁC) đã sạch nợ,
    // không đẩy vào slot W12. Chỉ so === 0: null hoặc mọi giá trị khác vẫn
    // giữ để hàng đợi chờ hoàn (bal âm) và trường hợp chưa biết bal đều hiện.
    if (status === 'DEACTIVE' && balanceUsd === 0) continue;
    pick.push({
      cid: a.cid,
      loginEmail: maskEmail(a.loginEmail?.loginEmail ?? null, role),
      currency: a.currency || 'UNKNOWN',
      balanceNative: num(a.balanceAmount),
      balanceUsd,
      status: status || 'UNKNOWN',
      // Ưu tiên nhãn status khi có; nếu không có status nguy hiểm thì lấy nhãn
      // moneyRisk (đã phân biệt "còn dư sắp cạn" vs "nợ cao" theo dấu balance).
      reason: dangerStatus.has(status)
        ? `Status: ${status}`
        : risk?.label ?? 'Cần kiểm tra',
    });
  }
  pick.sort((a, b) => {
    // FIX-C1 · Rank 5 bậc, PAYMENT_ISSUE lên đầu (đang có alert CRITICAL,
    // nguy hiểm nhất). DEACTIVE tách xuống rank 2 (chờ hoàn — không phải
    // "đang cháy"). Comparator phụ balanceUsd ASC giữ nguyên.
    const rank = (r: string) =>
      r === 'PAYMENT_ISSUE' ? 0
      : r === 'LIMITED' || r === 'SUSPENDED' || r === 'CANCELLED' ? 1
      : r === 'DEACTIVE' ? 2
      : r === 'PAUSED' ? 3
      : 4;
    const rd = rank(a.status) - rank(b.status);
    if (rd !== 0) return rd;
    return (a.balanceUsd ?? Infinity) - (b.balanceUsd ?? Infinity);
  });
  return pick.slice(0, 8);
}

async function queryNewProjects(ctx: Ctx): Promise<NewProjectRow[]> {
  // AffiliateProgram is not workspace-scoped in schema — same pool for now.
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  // §HF-3 · CAP_NEW_PROJECTS + orderBy tất định (thêm tie-break id).
  const rows = await takeWithWarn<{
    id: string; platform: string; name: string; domain: string | null;
    commissionType: string | null; commissionRate: string | null; currency: string | null; crawledAt: Date;
  }>('queryNewProjects', CAP_NEW_PROJECTS, (tx) =>
    tx.affiliateProgram.findMany({
      where: { crawledAt: { gte: since }, status: 'active' },
      select: {
        id: true, platform: true, name: true, domain: true,
        commissionType: true, commissionRate: true, currency: true, crawledAt: true,
      },
      orderBy: [{ crawledAt: 'desc' }, { id: 'asc' }],
      take: CAP_NEW_PROJECTS,
    }),
  );
  return rows.map((r) => ({
    id: r.id,
    source: (r.platform || '').toUpperCase(),
    offerName: r.name,
    landingDomain: r.domain ?? '',
    payoutModel: r.commissionType ?? 'UNKNOWN',
    payoutAmount: r.commissionRate ? Number(r.commissionRate.replace(/[^\d.-]/g, '')) || null : null,
    currency: r.currency,
    discoveredAt: r.crawledAt.toISOString(),
  }));
}

async function queryTeamActivity(_ctx: Ctx, visibleCids: string[] | null): Promise<TeamActivityRow[]> {
  // Limited to recent sync events tied to visible CIDs — cheap proxy for team
  // motion without a dedicated activity table. `visibleCids` is passed in from
  // the accounts query result (same cache scope) instead of a fresh call to
  // visibleCidList — that helper reads cookies and would break unstable_cache.
  const cidFilter = visibleCids ? { cid: { in: visibleCids } } : {};
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  // §HF-3 · CAP_SYNC_LOG_ACTIVITY + orderBy tất định (thêm tie-break id).
  const rows = await takeWithWarn<{ source: string | null; cid: string | null; status: string; recordsReceived: number; startedAt: Date }>(
    'queryTeamActivity', CAP_SYNC_LOG_ACTIVITY, (tx) =>
      tx.syncLog.findMany({
        where: { ...cidFilter, startedAt: { gte: since } },
        select: { source: true, cid: true, status: true, recordsReceived: true, startedAt: true },
        orderBy: [{ startedAt: 'desc' }, { id: 'asc' }],
        take: CAP_SYNC_LOG_ACTIVITY,
      }),
  );
  return rows.map<TeamActivityRow>((r) => ({
    employeeName: '',
    action: r.source ?? 'sync',
    targetLabel: r.cid ?? '',
    at: r.startedAt.toISOString(),
  }));
}

async function queryMonthlyPL(ctx: Ctx, visibleCids: string[] | null): Promise<MonthlyPLRow[]> {
  // Last 7 months rolling — DailyRollup as fast path.
  const now = new Date();
  const months: Array<{ ym: string; start: Date; end: Date }> = [];
  for (let i = 6; i >= 0; i--) {
    const anchor = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1);
    const ym = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}`;
    months.push({ ym, start: anchor, end: new Date(nextMonth.getTime() - 1) });
  }

  const start = months[0].start;
  const end = months[months.length - 1].end;
  const startYmd = ymdVN(start);
  const endYmd = ymdVN(end);

  // §HF-3 · CAP_* + orderBy tất định + warn cho 3 truy vấn (D211 · D203).
  const [rollup, expense, commission] = await Promise.all([
    takeWithWarn<{ date: string; costUsd: unknown; commissionUsd: unknown }>(
      'queryMonthlyPL.rollup', CAP_ROLLUP, (tx) =>
        tx.dailyRollup.findMany({
          where: { ...wsFilter(ctx), date: { gte: startYmd, lte: endYmd } },
          select: { date: true, costUsd: true, commissionUsd: true },
          orderBy: [{ date: 'asc' }, { id: 'asc' }],
          take: CAP_ROLLUP,
        }),
    ),
    takeWithWarn<ExpenseRow & { date: string }>(
      'queryMonthlyPL.expense', CAP_EXPENSES, (tx) =>
        tx.expense.findMany({
          where: { ...wsFilter(ctx), date: { gte: startYmd, lte: endYmd } },
          select: { date: true, amount: true, amountUsd: true, currency: true, category: true },
          orderBy: [{ date: 'asc' }, { id: 'asc' }],
          take: CAP_EXPENSES,
        }),
    ),
    takeWithWarn<CommissionRow & { entryDate: string }>(
      'queryMonthlyPL.commission', CAP_COMMISSION, (tx) =>
        tx.commissionEntry.findMany({
          where: {
            ...wsFilter(ctx),
            // N2 · widen entryDate WHERE so earnedMonth-derived rows survive; JS filter tightens.
            entryDate: { gte: widenEntryDateRange(startYmd, endYmd).from, lte: widenEntryDateRange(startYmd, endYmd).to },
            ...(visibleCids ? { OR: [{ matchedCid: { in: visibleCids } }, { matchedCid: null }] } : {}),
          },
          select: {
            entryDate: true, earnedMonth: true, status: true,
            grossAmount: true, currency: true, gatewayType: true, gatewayFee: true, gatewayFeeUsd: true,
            // K3b V5 · 3 field mới cho ctx-path.
            currencyId: true, saleRateVnd: true, soldAt: true,
          },
          orderBy: [{ entryDate: 'asc' }, { id: 'asc' }],
          take: CAP_COMMISSION,
        }),
    ),
  ]);

  const bucket = (ym: string) => months.find((m) => m.ym === ym);
  const monthOf = (ymd: string) => ymd.slice(0, 7); // "YYYY-MM"

  const acc: Record<string, { pay: number; comm: number; commPending: number; op: number }> = {};
  for (const m of months) acc[m.ym] = { pay: 0, comm: 0, commPending: 0, op: 0 };

  for (const r of rollup) {
    const m = monthOf(r.date);
    if (acc[m]) acc[m].pay += num(r.costUsd);
  }
  for (const e of expense) {
    const m = monthOf(e.date);
    if (acc[m]) acc[m].op += expenseRowUsd(e);
  }
  // K3b V5 · Xây saleRateMap 1 lần per query — cùng scope wsFilter với findMany bên trên.
  const usdCtx = await getCommissionUsdContext(wsFilter(ctx));

  // N2 · bucket by earnedMonth (fallback: monthOf(entryDate) - 1). N4 · split RECEIVED
  // vs PENDING+RECEIVED so widget can render "Lãi (đã nhận)" and "Lãi (gồm dự kiến)".
  for (const c of commission) {
    const m = earnedMonthOf(c);
    if (acc[m]) {
      acc[m].comm += commissionRowUsdReceivedWithCtx(c, usdCtx);
      acc[m].commPending += commissionRowUsdPendingWithCtx(c, usdCtx);
    }
  }

  return months.map<MonthlyPLRow>((m) => {
    const b = acc[m.ym];
    // N4 · netProfit uses RECEIVED only (Jason chốt: chia tiền dùng cột đã nhận).
    const netProfitUsd = b.comm - b.pay - b.op;
    return {
      month: m.ym,
      netProfitUsd,
      commissionUsd: b.comm,
      totalPayUsd: b.pay,
      taxFeeUsd: 0, // not decomposed in monthly rollup — surfaces at hero/sub level
      opCostUsd: b.op,
    };
  });
}

// §HF-2 (25/08) · Top Projects đọc SAO KÊ (D232/D235) · Total Pay period diff
// (D227) · nhãn "đang chạy" per hàng (D251/D253) · giữ bất đối xứng khoá
// ws (D228) · chỉ chạy cho kỳ trùng biên tháng (D244).
//
// Ràng buộc kiến trúc (ARCH §7 THỪA KẾ):
//   - Không đọc DB trong helper thuần — caller (this file) lọc CID bằng
//     `ctx.accountsFilter` (= visibleAccountsFilter) TRƯỚC khi truyền row
//     vào `sumStatementsByKey`.
//   - Cột `commissionUsd`/`commissionUsdAccrual` từ `DailyRollupByOffer`
//     (trục ngày) vẫn dùng cho commission. Chỉ CỘT CHI PHÍ + TỔNG PAY đổi
//     sang trục kỳ. Cả hai trục PHỦ CÙNG khoảng lịch vì D244 đã ép kỳ
//     phải trùng biên tháng — đó là lý do tỷ số roi1 có nghĩa.
//   - `paymentsTotal` (native) đã `Math.abs` + đã trừ refund tại điểm ghi
//     (D221 · sync-upsert.ts:228 · statement-history/route.ts:68). Nhân
//     `convRateUsd` là ra USD; CẤM trừ `paymentsRefunded` lần hai.
type PayAccount = {
  id: number;
  cid: string;
  affiliateOfferId: number | null;
  closedAt: Date | null;
};

async function queryTopProjects(ctx: Ctx): Promise<{ mode: TopProjectsMode; rows: TopProjectRow[] }> {
  // ── BƯỚC 1 · Cổng kỳ (D244) ─────────────────────────────────────────
  // Kỳ trôi hoặc custom cắt đôi tháng ⇒ Top Projects KHÔNG hiển thị số.
  // Hai lớp kiểm: `granularityOf` đã pre-resolve ở ctx, `monthsFullyCovered`
  // liệt kê tháng phủ trọn (nới vế `to` theo G1 để nhận MTD/YTD).
  if (ctx.granularity !== 'PERIOD') {
    return { mode: ctx.tpMode, rows: [] };
  }
  const monthsInfo = monthsFullyCovered(
    { from: ctx.range.fromDate, to: ctx.range.toDate },
    ctx.range.toDate, // preset PERIOD (MTD/Q hiện tại) đã kẹp `to = hôm nay VN`
                      // ở resolveTimeframe; PrevMonth/Q đóng thì `to = cuối tháng`.
                      // Cả hai đều đạt vế G1 với now = range.toDate.
  );
  if (!monthsInfo.aligned || monthsInfo.months.length === 0) {
    return { mode: ctx.tpMode, rows: [] };
  }

  // ── BƯỚC 2 · Rollup — CHỈ cho hoa hồng ──────────────────────────────
  // BỎ `costUsd` khỏi select (γ TopProjects khai tử — D207 vế ③ đóng).
  // `roi` cột không consumer nào đọc — bỏ luôn để select tối thiểu.
  const startYmd = ymdVN(new Date(ctx.range.from));
  const endYmd = ymdVN(new Date(ctx.range.to));
  // §HF-3 · CAP_ROLLUP_BY_OFFER + orderBy tất định + warn (bổ sung theo P3
  // điều kiện 1 — trước HF-3 site này thiếu cả orderBy lẫn warn).
  const rollup = await takeWithWarn<{
    affiliateOfferId: number;
    commissionUsd: unknown;
    commissionUsdAccrual: unknown;
  }>('queryTopProjects.rollup', CAP_ROLLUP_BY_OFFER, (tx) =>
    tx.dailyRollupByOffer.findMany({
      where: { ...wsFilter(ctx), date: { gte: startYmd, lte: endYmd } },
      select: {
        affiliateOfferId: true,
        commissionUsd: true,        // RECEIVED · cash · hiển thị cột "Đã về"
        commissionUsdAccrual: true, // ACCRUAL · tử số roi1/pnl
      },
      orderBy: [{ date: 'asc' }, { affiliateOfferId: 'asc' }, { id: 'asc' }],
      take: CAP_ROLLUP_BY_OFFER,
    }),
  );
  if (rollup.length === 0) return { mode: ctx.tpMode, rows: [] };

  // Giữ NGUYÊN nguồn offerIds (suy từ rollup) — tập hàng hiển thị KHÔNG đổi.
  const offerIds = Array.from(new Set(rollup.map((r) => r.affiliateOfferId)));
  const offers = await withTimeoutFallback(
    (tx) => tx.affiliateOffer.findMany({
      where: { id: { in: offerIds } },
      // D228 · workspaceId cần cho DETAIL_REF (khoá `ws?dom?ref`, chống gộp chéo).
      select: { id: true, landingDomain: true, refCode: true, offerName: true, workspaceId: true },
    }),
    [],
  );
  const offerMap = new Map(offers.map((o) => [o.id, o]));

  // ── BƯỚC 3 · Account visible qua ctx.accountsFilter + closedAt ──────
  // D233 · quy chi phí per-project từ `affiliateOfferId` HIỆN TẠI của CID
  // (cấm chia tỷ lệ theo thời gian). Select mở rộng: thêm `id`+`cid`
  // (khoá vào statement query) và `closedAt` (D251/D253 · nhãn "đang chạy").
  // §HF-3 · thay hằng cục bộ `PAY_ACCOUNTS_TAKE` bằng CAP_ACCOUNTS chung
  // (P2 · cùng model, cùng giá trị 5000). takeWithWarn thay khối warn tay.
  const payAccounts = await takeWithWarn<PayAccount>(
    'queryTopProjects.payAccounts', CAP_ACCOUNTS, (tx) =>
      tx.googleAdsAccount.findMany({
        where: {
          ...ctx.accountsFilter,
          affiliateOfferId: { in: offerIds },
        },
        select: { id: true, cid: true, affiliateOfferId: true, closedAt: true },
        orderBy: { id: 'asc' }, // D211 · take + orderBy = xác định
        take: CAP_ACCOUNTS,
      }),
  );
  if (payAccounts.length === 0) return { mode: ctx.tpMode, rows: [] };

  // ── BƯỚC 4 · Sao kê AccountStatementPeriod ──────────────────────────
  // Truy vấn theo (accountId, year, month). Trần cứng có tên + cảnh báo
  // (D211). Trong prod hiện tại: 61 dòng/61 CID · phần lớn 1 tháng — trần
  // 20000 dư sức, nhưng khai để cook đúng luật, không cho độ phủ hôm nay.
  // §HF-3 · thay hằng cục bộ `STATEMENT_ROWS_TAKE` bằng CAP_STATEMENT_ROWS
  // chung + takeWithWarn (P2 · giữ giá trị 20000).
  const visibleAccountIds = payAccounts.map((a) => a.id);
  const yearMonthPairs = monthsInfo.months;
  const statementRows = await takeWithWarn<{
    accountId: number; cid: string; year: number; month: number;
    spendTotal: unknown; otherCost: unknown; adjustmentTotal: unknown; feesTotal: unknown;
    paymentsTotal: unknown; convRateUsd: unknown;
  }>('queryTopProjects.statementRows', CAP_STATEMENT_ROWS, (tx) =>
    tx.accountStatementPeriod.findMany({
      where: {
        accountId: { in: visibleAccountIds },
        OR: yearMonthPairs.map((ym) => ({ year: ym.year, month: ym.month })),
      },
      select: {
        accountId: true, cid: true, year: true, month: true,
        spendTotal: true, otherCost: true, adjustmentTotal: true, feesTotal: true,
        paymentsTotal: true, convRateUsd: true,
      },
      orderBy: [{ accountId: 'asc' }, { year: 'asc' }, { month: 'asc' }],
      take: CAP_STATEMENT_ROWS,
    }),
  );

  // ── BƯỚC 5 · Counter offer-ngoài-rollup (RD-04 · không im lặng) ─────
  // CID có sao kê trong kỳ mà offer của nó KHÔNG nằm trong `offerIds`
  // (rollup) ⇒ đếm + cảnh báo. Với luật giữ nguồn offerIds từ rollup,
  // CID đó không chảy vào hàng nào — phải thấy trong log.
  const offerIdsSet = new Set(offerIds);
  const cidsWithStatement = new Set(statementRows.map((s) => s.cid));
  let offerOutsideRollupCount = 0;
  for (const a of payAccounts) {
    if (cidsWithStatement.has(a.cid) && a.affiliateOfferId != null && !offerIdsSet.has(a.affiliateOfferId)) {
      offerOutsideRollupCount += 1;
    }
  }
  if (offerOutsideRollupCount > 0) {
    console.warn(
      `[queryTopProjects] ${offerOutsideRollupCount} CID có sao kê trong kỳ ` +
      `nhưng offer nằm ngoài tập rollup (không hiển thị) · ` +
      `ws=${ctx.workspaceIds.join(',') || 'ALL'}`,
    );
  }

  // ── BƯỚC 6 · Chuẩn hoá row cho sumStatementsByKey ───────────────────
  // Ghi chú: BỐN vế native (spend/other/adj/fees) cộng bằng
  // `computeNetCostNative` — MỘT nguồn (RULE-3) với writer AOS Sheet
  // (V6) và với `computeUsdFrozen` (dedupe.mjs).
  type RowInput = {
    accountId: number; cid: string;
    landingDomain: string; refCode: string; workspaceId: number | null;
    netCostNative: number | null; paymentsNative: number | null;
    convRateUsd: number | null;
  };
  const accountToOffer = new Map(payAccounts.map((a) => [a.id, a]));
  const rowsBase: RowInput[] = [];
  for (const s of statementRows) {
    const acc = accountToOffer.get(s.accountId);
    if (!acc) continue;
    const offer = acc.affiliateOfferId != null ? offerMap.get(acc.affiliateOfferId) : null;
    if (!offer) continue; // CID chưa gán offer HOẶC offer ngoài rollup — đã đếm ở bước 5
    const netCostNative = computeNetCostNative({
      spendTotal:      s.spendTotal      != null ? Number(s.spendTotal)      : null,
      otherCost:       s.otherCost       != null ? Number(s.otherCost)       : null,
      adjustmentTotal: s.adjustmentTotal != null ? Number(s.adjustmentTotal) : null,
      feesTotal:       s.feesTotal       != null ? Number(s.feesTotal)       : null,
    });
    // D221 · paymentsTotal đã abs, đã trừ refund. Nhân rate ra USD.
    const paymentsNative = s.paymentsTotal != null ? Number(s.paymentsTotal) : null;
    const convRateUsd = s.convRateUsd != null ? Number(s.convRateUsd) : null;
    rowsBase.push({
      accountId: acc.id, cid: acc.cid,
      landingDomain: offer.landingDomain || 'unknown',
      refCode: offer.refCode || 'primary',
      workspaceId: offer.workspaceId,
      netCostNative, paymentsNative, convRateUsd,
    });
  }

  // ── BƯỚC 7 · D251/D253 · nhãn "đang chạy" per CID → hàng ────────────
  // "Nhiều nhất một tháng" trong kỳ có thể đang chạy: tháng hiện tại VN.
  // Logic 2 vế (tháng chưa hết + closedAt==null) nằm trong helper thuần
  // `isAccountRunningMonth` (V1 · testable).
  const nowVN = ctx.range.toDate;
  const nowVNFields = (() => {
    const VN_OFFSET_MS = 7 * 3600 * 1000;
    const u = new Date(nowVN.getTime() + VN_OFFSET_MS);
    return { y: u.getUTCFullYear(), m: u.getUTCMonth() + 1 }; // month 1-12
  })();
  const candidateRunningMonth = monthsInfo.months.find(
    (ym) => ym.year === nowVNFields.y && ym.month === nowVNFields.m,
  ) ?? null;
  function accountRunningMonth(acc: PayAccount): { year: number; month: number } | null {
    if (candidateRunningMonth == null) return null;
    return isAccountRunningMonth(acc, candidateRunningMonth, nowVN) ? candidateRunningMonth : null;
  }

  // ── BƯỚC 8 · Gom byDomain + byRef (D228) ────────────────────────────
  // byDomain: key = domain (CỐ Ý không có ws) — gộp xuyên workspace.
  // byRef:    key = `${wsKey}?${dom}?${ref}` — tách theo workspace (chống
  //           cross-tenant leak khi SYSTEM viewMode='all').
  const byDomainNetPay = sumStatementsByKey(
    rowsBase.map((r) => ({
      key: r.landingDomain, cid: r.cid,
      netCostNative: r.netCostNative, paymentsNative: r.paymentsNative,
      convRateUsd: r.convRateUsd,
    })),
  );
  const byRefNetPay = sumStatementsByKey(
    rowsBase.map((r) => ({
      key: `${r.workspaceId ?? 0}?${r.landingDomain}?${r.refCode}`, cid: r.cid,
      netCostNative: r.netCostNative, paymentsNative: r.paymentsNative,
      convRateUsd: r.convRateUsd,
    })),
  );

  // Commission (giữ nguyên nguồn rollup) — gom PHẢI cùng khoá với ở trên.
  type CommAgg = { landingDomain: string; refCodes: Set<string>; comm: number; commAccrual: number; workspaceId: number | null };
  const commByDomain = new Map<string, CommAgg>();
  const commByRef = new Map<string, CommAgg>();
  for (const r of rollup) {
    const o = offerMap.get(r.affiliateOfferId);
    if (!o) continue;
    const dom = o.landingDomain || 'unknown';
    const ref = o.refCode || 'primary';
    let d = commByDomain.get(dom);
    if (!d) { d = { landingDomain: dom, refCodes: new Set(), comm: 0, commAccrual: 0, workspaceId: null }; commByDomain.set(dom, d); }
    d.refCodes.add(ref);
    d.comm += num(r.commissionUsd);
    d.commAccrual += num(r.commissionUsdAccrual);
    const wsKey = o.workspaceId ?? 0;
    const refKey = `${wsKey}?${dom}?${ref}`;
    let x = commByRef.get(refKey);
    if (!x) { x = { landingDomain: dom, refCodes: new Set([ref]), comm: 0, commAccrual: 0, workspaceId: o.workspaceId }; commByRef.set(refKey, x); }
    x.comm += num(r.commissionUsd);
    x.commAccrual += num(r.commissionUsdAccrual);
  }

  // ── BƯỚC 9 · CID visible + running status per key (D251/D253) ───────
  // Nhóm CID theo cùng khoá bảng trên để đếm `missingCidCount` và tính
  // `runningMonth` per hàng (còn CID chạy ⇒ hàng chạy).
  const cidsByDomain = new Map<string, Set<string>>();
  const runningByDomain = new Map<string, boolean>();
  const cidsByRef = new Map<string, Set<string>>();
  const runningByRef = new Map<string, boolean>();
  for (const a of payAccounts) {
    const offer = a.affiliateOfferId != null ? offerMap.get(a.affiliateOfferId) : null;
    if (!offer) continue;
    const dom = offer.landingDomain || 'unknown';
    const ref = offer.refCode || 'primary';
    const wsKey = offer.workspaceId ?? 0;
    const refKey = `${wsKey}?${dom}?${ref}`;
    if (!cidsByDomain.has(dom)) cidsByDomain.set(dom, new Set());
    cidsByDomain.get(dom)!.add(a.cid);
    if (!cidsByRef.has(refKey)) cidsByRef.set(refKey, new Set());
    cidsByRef.get(refKey)!.add(a.cid);
    if (accountRunningMonth(a) != null) {
      runningByDomain.set(dom, true);
      runningByRef.set(refKey, true);
    }
  }

  // Helper build TopProjectRow từ hai bảng (netPay + comm) + counter + running.
  function buildRow(opts: {
    key: string;
    landingDomain: string;
    refCodes: string[];
    refCode?: string;
    netPay: { netCostUsd: number | null; totalPayUsd: number | null; cidCount: number; periodCount: number; missingRate: number; missingNet: number; missingPay: number; missingPeriods: number } | undefined;
    comm: CommAgg | undefined;
    visibleCidCount: number;
    running: boolean;
  }): TopProjectRow {
    const netCostPeriodUsd = opts.netPay?.netCostUsd ?? null;
    const totalPayPeriodUsd = opts.netPay?.totalPayUsd ?? null;
    const commAccrual = opts.comm?.commAccrual ?? 0;
    const commRcv = opts.comm?.comm ?? 0;
    // roi1/pnl null khi netCostPeriodUsd null (cùng luật với vế null của D142 —
    // mẫu số không có thì không tính, không phải 0).
    const roi1 = netCostPeriodUsd != null && netCostPeriodUsd > 0 ? commAccrual / netCostPeriodUsd : (netCostPeriodUsd == null ? null : 0);
    const pnlUsd = netCostPeriodUsd != null ? commAccrual - netCostPeriodUsd : null;
    const statementCidCount = opts.netPay?.cidCount ?? 0;
    const statementPeriodCount = opts.netPay?.periodCount ?? 0;
    const missingCidCount = Math.max(0, opts.visibleCidCount - statementCidCount);
    const runningMonth = opts.running ? { year: nowVNFields.y, month: nowVNFields.m } : null;
    return {
      key: opts.key,
      landingDomain: opts.landingDomain,
      refCodes: opts.refCodes,
      refCode: opts.refCode,
      totalPayPeriodUsd,
      netCostPeriodUsd,
      commissionUsd: commRcv,
      commissionAccrualUsd: commAccrual,
      roi1,
      pnlUsd,
      statementCidCount, statementPeriodCount, missingCidCount,
      runningMonth,
    };
  }

  if (ctx.tpMode === 'DETAIL_REF') {
    const keys = new Set<string>([...byRefNetPay.keys(), ...commByRef.keys()]);
    const rows: TopProjectRow[] = [];
    for (const key of keys) {
      const comm = commByRef.get(key);
      const netPay = byRefNetPay.get(key);
      // landingDomain + ref từ comm (nếu có) hoặc từ key parse.
      let dom = 'unknown', ref = 'primary';
      if (comm) { dom = comm.landingDomain; ref = comm.refCodes.values().next().value ?? 'primary'; }
      else { const parts = key.split('?'); dom = parts[1] ?? 'unknown'; ref = parts[2] ?? 'primary'; }
      const visibleCidCount = cidsByRef.get(key)?.size ?? 0;
      const running = runningByRef.get(key) === true;
      rows.push(buildRow({
        key, landingDomain: dom, refCodes: [ref], refCode: ref,
        netPay, comm, visibleCidCount, running,
      }));
    }
    // Sort theo field mới `netCostPeriodUsd` (null xuống cuối).
    rows.sort((a, b) => (b.netCostPeriodUsd ?? -1) - (a.netCostPeriodUsd ?? -1));
    return { mode: 'DETAIL_REF', rows: rows.slice(0, 20) };
  }

  const keys = new Set<string>([...byDomainNetPay.keys(), ...commByDomain.keys()]);
  const rows: TopProjectRow[] = [];
  for (const key of keys) {
    const comm = commByDomain.get(key);
    const netPay = byDomainNetPay.get(key);
    const refCodes = comm ? Array.from(comm.refCodes) : [];
    const visibleCidCount = cidsByDomain.get(key)?.size ?? 0;
    const running = runningByDomain.get(key) === true;
    rows.push(buildRow({
      key, landingDomain: key, refCodes,
      netPay, comm, visibleCidCount, running,
    }));
  }
  rows.sort((a, b) => (b.netCostPeriodUsd ?? -1) - (a.netCostPeriodUsd ?? -1));
  return { mode: 'AGGREGATE_DOMAIN', rows: rows.slice(0, 10) };
}

async function queryStrategyMatrix(ctx: Ctx): Promise<StrategyMatrixBlock> {
  if (ctx.role === 'STAFF') return null; // D17

  const startYmd = ymdVN(new Date(ctx.range.from));
  const endYmd = ymdVN(new Date(ctx.range.to));

  // Patch P12 · guard NULL / non-object / missing keys via raw SQL. Prisma
  // JSONB filters can't express `jsonb_typeof = 'object'`, so use $queryRaw.
  type MatrixRow = { strategy: string; audience: string; roi_avg: number; n: number };
  const wsClause = ctx.workspaceIds.length
    ? `ao."workspaceId" IN (${ctx.workspaceIds.join(',')})`
    : `TRUE`;
  const rows = await withTimeoutFallback<MatrixRow[]>(
    (tx) => tx.$queryRawUnsafe<MatrixRow[]>(`
      SELECT
        ao."setupProfile"->>'bidStrategy' AS strategy,
        aud AS audience,
        AVG(dro."roi")::float AS roi_avg,
        COUNT(*)::int AS n
      FROM "AffiliateOffer" ao
      CROSS JOIN LATERAL jsonb_array_elements_text(ao."setupProfile"->'audience') AS aud
      JOIN "DailyRollupByOffer" dro ON dro."affiliateOfferId" = ao.id
      WHERE ${wsClause}
        AND dro."date" BETWEEN '${startYmd}' AND '${endYmd}'
        AND ao."setupProfile" IS NOT NULL
        AND jsonb_typeof(ao."setupProfile") = 'object'
        AND ao."setupProfile" ? 'bidStrategy'
        AND ao."setupProfile" ? 'audience'
        AND jsonb_typeof(ao."setupProfile"->'audience') = 'array'
        AND ao."setupProfile"->>'bidStrategy' IS NOT NULL
        AND dro."roi" IS NOT NULL
      GROUP BY strategy, audience
      HAVING COUNT(*) >= 3
    `),
    [],
  );

  const totalWithProfile = await withTimeoutFallback(
    (tx) => tx.affiliateOffer.count({
      where: { ...wsFilter(ctx), setupProfile: { not: Prisma_JsonNull() } as any },
    }),
    0,
  );

  const totalCells = rows.length;
  if (totalCells === 0) {
    return {
      rows: [], cols: [], cells: [], winners: [],
      dataAvailability: {
        totalCampaignsWithProfile: totalWithProfile,
        profileFilledRatio: 0,
        lowDataWarning: true,
      },
    };
  }

  const rowsUniq = Array.from(new Set(rows.map((r) => r.strategy))).sort();
  const colsUniq = Array.from(new Set(rows.map((r) => r.audience))).sort();
  const cells: number[][] = rowsUniq.map(() => colsUniq.map(() => 0));
  for (const r of rows) {
    const ri = rowsUniq.indexOf(r.strategy);
    const ci = colsUniq.indexOf(r.audience);
    if (ri >= 0 && ci >= 0) cells[ri][ci] = r.roi_avg;
  }
  const flat = rows
    .slice()
    .sort((a, b) => b.roi_avg - a.roi_avg)
    .slice(0, 3);
  return {
    rows: rowsUniq, cols: colsUniq, cells,
    winners: flat.map((f, idx) => ({
      strategy: f.strategy,
      audience: f.audience,
      roi: f.roi_avg,
      rank: (idx + 1) as 1 | 2 | 3,
    })),
    dataAvailability: {
      totalCampaignsWithProfile: totalWithProfile,
      profileFilledRatio: totalWithProfile > 0 ? Math.min(1, rows.length / totalWithProfile) : 0,
      lowDataWarning: rows.reduce((s, r) => s + r.n, 0) < 30,
    },
  };
}

// tiny inline import shim so we don't pull the whole Prisma namespace on hot path
function Prisma_JsonNull() {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { Prisma } = require('@prisma/client') as { Prisma: { JsonNull: unknown } };
  return Prisma.JsonNull;
}

// ─── Payload assembly ────────────────────────────────────────────────────

async function assemble(ctx: Ctx): Promise<DashboardV1Payload> {
  const accounts = await queryVisibleAccounts(ctx);
  const cids = accounts.map((a) => a.cid);
  const visibleCids = cids.length ? cids : null;
  const [
    commissionCur, commissionPrev,
    expenseCur, expensePrev,
    monthly,
    topProjects,
    alerts,
    tasks, newProjects, teamActivity,
    matrix,
    usdCtx, // K3b V5 · saleRateMap 1 lần per query — cùng scope wsFilter với commissionCur/Prev.
  ] = await Promise.all([
    queryCommissionForPeriod(ctx, ctx.range, visibleCids),
    queryCommissionForPeriod(ctx, ctx.prev, visibleCids),
    queryExpenseTotals(ctx, ctx.range),
    // FIX-E-d (2026-08-08) · hoist expensePrev vô điều kiện. Trước FIX-E-d:
    // await lẻ trong `if (ctx.compare)` ⇒ query này TUẦN TỰ sau batch khi
    // ?cmp=1; nay chạy song song trong cùng Promise.all (độ trễ thực chưa đo
    // — RULE-1, không ghi số ước lượng). Nguồn DUY NHẤT cho opCostPrevUsd →
    // dùng ở netProfitPrev (:969) + compareBlock (:1093).
    queryExpenseTotals(ctx, ctx.prev),
    queryMonthlyPL(ctx, visibleCids),
    queryTopProjects(ctx),
    queryAlertsSummary(visibleCids),
    querySideTasks(ctx),
    queryNewProjects(ctx),
    queryTeamActivity(ctx, visibleCids),
    queryStrategyMatrix(ctx),
    getCommissionUsdContext(wsFilter(ctx)),
  ]) as [
    Awaited<ReturnType<typeof queryCommissionForPeriod>>,
    Awaited<ReturnType<typeof queryCommissionForPeriod>>,
    Awaited<ReturnType<typeof queryExpenseTotals>>,
    Awaited<ReturnType<typeof queryExpenseTotals>>,
    Awaited<ReturnType<typeof queryMonthlyPL>>,
    Awaited<ReturnType<typeof queryTopProjects>>,
    Awaited<ReturnType<typeof queryAlertsSummary>>,
    Awaited<ReturnType<typeof querySideTasks>>,
    Awaited<ReturnType<typeof queryNewProjects>>,
    Awaited<ReturnType<typeof queryTeamActivity>>,
    Awaited<ReturnType<typeof queryStrategyMatrix>>,
    CommissionUsdCtx,
  ];

  // CANON v2 · D31 · D208 (HF-1 · 23/08) — netCost per-workspace từ cột lưu.
  // Nguồn DUY NHẤT là cột `netCostUsd` LPP đã ghi từ Billing Details của
  // Google (sync-upsert.ts:109). CẤM tự cộng 4 vế `spend+other+adj+fees` —
  // đó là dựng bản thứ hai của phép tính Google đã cho sẵn, lệch ngay khi
  // Google đổi cách gộp (RULE-3 · D210). Downstream `budget.netCostUsd`
  // dùng thẳng biến này (D209 · computeBudgetFromNetCost input duy nhất).
  // Nhãn UI vẫn là "Total Ads" (GLOSSARY §1 v2); tên biến code mã hoá
  // grain per-workspace (D208 · 4 tên rời cho 4 grain).
  const netCostWorkspaceUsd = accounts.reduce((s, a) => s + num(a.netCostUsd), 0);
  const totalPayUsd = sumUsdBucket(accounts, 'paymentsTotalUsd');
  // C1 (2026-08-06 · CANON §2) — adjustment cộng vào netCost hạ nguồn. Dấu
  // gốc thường ÂM (Overdelivery/Overrun ở Google Ads) — cộng nguyên dấu.
  const adjustmentUsd = sumUsdBucket(accounts, 'adjustmentTotalUsd');
  // PLAN §3 R6 + REVIEW FIX-2 (2026-08-06) · fallback quyết định THEO TỪNG HÀNG.
  // Quyết định ở cấp danh mục (previous impl) sẽ bỏ rơi phí của nhóm chưa
  // tách VAT ngay khi có 1 hàng đã tách — trong prod 100% NULL nên chưa lộ,
  // nhưng khi §1.1b (map feesBreakdown) bật cuốn chiếu sẽ mất phí hàng loạt.
  // Ca đặc biệt: CID chỉ có phí KHÔNG-VAT (France Regulatory + UK DST → tax=0,
  // fee>0) vẫn rơi vào nhánh đầu vì `t + f > 0`. Giữ điều kiện đó.
  let taxUsd = 0;
  let feeUsd = 0;
  // CANON §4b + REVIEW FIX-3 (2026-08-06) · "Total Bonus" đọc balanceAmountUsd,
  // KHÔNG tự tính từ netCost − pay. Ba lý do (BILLING_CANON §4b + §7 B14):
  //   1. Kỳ hiện tại im lặng → netCost−pay = 0 trong khi nợ carry-forward vẫn còn
  //   2. Triệt tiêu chéo — CID còn dư che CID đang nợ khi max(0,·) áp cấp tổng
  //   3. Bỏ sót startingBalance mang sang
  // Cộng max(0, ·) THEO TỪNG CID để cô lập triệt tiêu chéo (rule §4b bằng chứng 2).
  // Hàng NULL balanceAmountUsd → rơi về netCost − pay CỦA CHÍNH HÀNG ĐÓ, đếm cờ.
  let unpaidUsd = 0;
  let unpaidEstimatedRows = 0;
  for (const a of accounts) {
    const t = num(a.taxAmountUsd);
    const f = num(a.feeAmountUsd);
    if (t + f > 0) { taxUsd += t; feeUsd += f; }
    else { feeUsd += num(a.feesTotalUsd); }

    const bal = a.balanceAmountUsd == null ? null : num(a.balanceAmountUsd);
    if (bal != null) {
      unpaidUsd += Math.max(0, bal);
    } else {
      // CANON §2 · rowNet phải include otherCost (B15) và adjustmentTotal (C1).
      // Bỏ otherCost ra → CID kiểu 462 (spend=0, otherCost>0) unpaid=0 giả.
      // Bỏ adjustment ra → lệch đúng bằng adjustment (thường ÂM, unpaid bị đẩy CAO hơn thực).
      const rowNet = num(a.spendTotalUsd) + num(a.otherCostUsd)
                   + num(a.adjustmentTotalUsd) + num(a.feesTotalUsd);
      // C2 (2026-08-06) · chỉ đếm ước tính khi thực sự đóng góp > 0. Trước C2,
      // hàng NULL balance nhưng rowNet ≤ pay (không nợ ước tính) vẫn ++ cờ,
      // thổi con số "estimated rows" lên trong khi tổng unpaid không đổi.
      const rowUnpaid = Math.max(0, rowNet - num(a.paymentsTotalUsd));
      if (rowUnpaid > 0) {
        unpaidUsd += rowUnpaid;
        unpaidEstimatedRows++;
      }
    }
  }
  // HF-1 (D209 · 23/08) — computeBudgetFromNetCost nhận THẲNG netCost đã
  // đầy đủ (spend+other+adj+fees). KHÔNG còn workaround pass adj/tax/fee=0
  // (β khai tử · D207). Loop `taxUsd/feeUsd/adjustmentUsd` phía trên vẫn
  // giữ vì `rowNet` fallback của unpaid cần biết per-row (guard e âm neo
  // `feesTotalUsd`+`adjustmentTotalUsd` trong phép cộng).
  const budget = computeBudgetFromNetCost({
    netCostWorkspaceUsd, totalPayUsd,
    unpaidUsdOverride: unpaidUsd,
  });

  // CANON §4 · Revenue split.
  //   commissionUsd (legacy)   = all-status (kept as-is so Phase B tiles/consumers
  //                              don't shift meaning during the transition)
  //   commissionEarnedUsd (N2) = mọi status ≠ DECLINED — dùng cho dồn tích
  //   commissionReceivedUsd    = RECEIVED only — dùng cho tiền mặt (CANON §5)
  // K3b V5 · ctx-path: quy non-USD qua saleRateMap; unsold-non-usd/no-rate ⇒ 0.
  const commissionUsd = commissionCur.reduce((s, r) => s + commissionRowUsdWithCtx(r, usdCtx).usd, 0);
  const commissionEarnedUsd = commissionCur.reduce((s, r) => s + commissionRowUsdPendingWithCtx(r, usdCtx), 0);
  const commissionReceivedUsd = commissionCur.reduce((s, r) => s + commissionRowUsdReceivedWithCtx(r, usdCtx), 0);
  const gatewayFeeSum = commissionCur.reduce((s, r) => s + gatewayFeeUsd(r), 0);
  const opCostUsd = expenseCur.reduce((s, r) => s + expenseRowUsd(r), 0);
  // FIX-E-d (2026-08-08) · compute vô điều kiện. Trước FIX-E-d: chỉ compute
  // trong compareBlock (:1058) ⇒ netProfitPrev không có `opCostPrev` để trừ ⇒
  // opCost triệt tiêu (cùng số 2 vế) ⇒ Δ bỏ qua ΔopCost. Sau: dùng ở
  // netProfitPrev + compareBlock — 1 nguồn duy nhất (wiring-guard).
  const opCostPrevUsd = expensePrev.reduce((s, r) => s + expenseRowUsd(r), 0);
  const commissionPrevUsd = commissionPrev.reduce((s, r) => s + commissionRowUsdWithCtx(r, usdCtx).usd, 0);

  // K2b v2 · D311 clarify D304 · 4 số Commission MỞ RỘNG hero W6 cho kỳ
  // picker−1-tháng (D304 vế 1&2). Compute LUÔN không gate `if (ctx.compare)`
  // (widget cần kỳ trước mặc định · không đợi user tick `?cmp=1`). Reuse
  // `commissionPrev` HOISTED ở Promise.all line 1147 (0 fetch mới · 0 query
  // mới · 0 round-trip · 0 network cost).
  //
  // Try/catch defensive (bài học K2b v1 rollback sha 520c72a crash /dashboard):
  // nếu 1 row bất thường (usdCtx invalid, saleRateVnd throw, status object
  // bất ngờ), fallback 4 field null · console.error log · KHÔNG crash
  // fetchDashboardData · `commissionUsd` cũ (line 1249) vẫn hiển UI.
  //
  // Enum literal filter đúng schema.prisma:1420: 'RECEIVED' · 'APPROVED' ·
  // 'PENDING' (không SETTLED — K2b v1 drift). Pattern `r.status === 'X'`
  // literal string (không dùng helper isReceivedStatus/isPendingLikeStatus
  // vì các helper đó có unknown-default RECEIVED semantic khác literal · D142).
  let w6ReceivedUsd: number | null = null;
  let w6TotalUsd: number | null = null;
  let w6ApprovedUsd: number | null = null;
  let w6PendingUsd: number | null = null;
  if (ctx.moneyVisible) {
    try {
      w6ReceivedUsd = commissionPrev.reduce(
        (s, r) => (r?.status === 'RECEIVED' ? s + commissionRowUsdWithCtx(r, usdCtx).usd : s),
        0,
      );
      w6TotalUsd = commissionPrev.reduce(
        (s, r) => s + commissionRowUsdWithCtx(r, usdCtx).usd,
        0,
      );
      w6ApprovedUsd = commissionPrev.reduce(
        (s, r) => (r?.status === 'APPROVED' ? s + commissionRowUsdWithCtx(r, usdCtx).usd : s),
        0,
      );
      w6PendingUsd = commissionPrev.reduce(
        (s, r) => (r?.status === 'PENDING' ? s + commissionRowUsdWithCtx(r, usdCtx).usd : s),
        0,
      );
    } catch (e) {
      console.error('[K2b-v2] hero W6 4-số compute failed, fallback null:', e);
      w6ReceivedUsd = null;
      w6TotalUsd = null;
      w6ApprovedUsd = null;
      w6PendingUsd = null;
    }
  }

  const dataHealth: DataHealth = {
    commissionEntriesTotal: commissionCur.length,
    commissionEntriesNonUsd: commissionCur.filter(isCommissionNonUsd).length,
    expenseEntriesTotal: expenseCur.length,
    expenseEntriesNonUsd: expenseCur.filter(isExpenseNonUsd).length,
  };

  const roi = computeRoiTerms({
    commissionUsd,
    totalPayUsd: budget.totalPayUsd,
    gatewayFeeUsd: gatewayFeeSum,
    opCostUsd,
    // CANON §5 · thread canonical accrual/cash halves so pnlAccrual/pnlCash
    // and roiAccrual/roiCash carry the correct system-of-record numerators.
    commissionEarnedUsd,
    commissionReceivedUsd,
    netCostUsd: budget.netCostUsd,
  });

  const gatewayRows = aggregateByGateway(
    commissionCur.map((r) => ({
      grossUsd: commissionRowUsdWithCtx(r, usdCtx).usd,
      feeUsd: gatewayFeeUsd(r),
      gatewayType: r.gatewayType,
    })),
  );

  const byGateway = gatewayRows.reduce<Record<GatewayBucket, number>>((m, g) => {
    m[g.gateway] = g.netUsd;
    return m;
  }, { PAYPAL: 0, WISE: 0, PAYONEER: 0, CRYPTO: 0, UNKNOWN: 0 });

  const commissionDeltaPct = commissionPrevUsd > 0
    ? ((commissionUsd - commissionPrevUsd) / commissionPrevUsd) * 100
    : 0;

  // CANON §5 · roi1Avg = commissionUsd / totalPayUsd. Guard is on the
  // DENOMINATOR (totalPayUsd) — previous guard on ads-cost field was wrong once
  // Ads and Pay became independent sources (PLAN §3 BUG-2).
  const roi1Avg = budget.totalPayUsd > 0 ? commissionUsd / budget.totalPayUsd : 0;

  // FIX-E-d (2026-08-08) · netProfitPrev dùng opCostPrevUsd (đã compute vô
  // điều kiện ở :898-b). Trạng thái Δ delta30dUsd SAU FIX-E-d:
  //   Δ = netProfitUsd − netProfitPrev
  //     = (commUsd − commPrev) − (gwFeeCur − gwFeePrev) − (opCostCur − opCostPrev)
  //     = Δcomm − ΔgwFee − ΔopCost
  // ⇒ Δ giờ phản ánh cả 3 biến động THEO KỲ (commission, gateway fee, opCost).
  //
  // `budget.totalPayUsd` VẪN xuất hiện ở cả 2 vế cùng số → triệt tiêu. Đây là
  // XẤP XỈ CÓ CHỦ Ý: nguồn `GoogleAdsAccount.paymentsTotalUsd` (:838) là
  // snapshot LUỸ KẾ frozen — không có `totalPayPrev`. Δ ngầm giả định
  // ΔtotalPay = 0. Gỡ được khi có bảng lịch sử tiền (cockpit project).
  //
  // 🟥 KHÔNG đổi `- budget.totalPayUsd` thành `- totalPayPrevUsd` mà không có
  // nguồn thật → sẽ pha một số hạng không định nghĩa được vào Δ (vi phạm §5).
  const netProfitPrev = commissionPrevUsd
    - commissionPrev.reduce((s, r) => s + gatewayFeeUsd(r), 0)
    - budget.totalPayUsd
    - opCostPrevUsd;
  const netProfitDeltaUsd = roi.netProfitUsd - netProfitPrev;

  // W13 expense breakdown
  const expenseByCategory = new Map<string, number>();
  for (const e of expenseCur) {
    const usd = expenseRowUsd(e);
    expenseByCategory.set(e.category, (expenseByCategory.get(e.category) ?? 0) + usd);
  }
  const expenseTotal = Array.from(expenseByCategory.values()).reduce((s, v) => s + v, 0);
  const w13Chips: ExpenseChip[] = Array.from(expenseByCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, usd]) => ({ category, usd, ratio: expenseTotal > 0 ? usd / expenseTotal : 0 }));

  // W15 alerts
  const alertBuckets = { critical: 0, warning: 0, info: 0 };
  for (const g of alerts.grouped) {
    const c = g._count._all;
    if (g.severity === 'CRITICAL') alertBuckets.critical += c;
    else if (g.severity === 'HIGH') alertBuckets.warning += c;
    else alertBuckets.info += c;
  }
  const topAlerts = alerts.top.map((a) => ({
    cid: a.relatedCid ?? undefined,
    message: a.title || a.message || '',
    severity: (a.severity === 'CRITICAL' ? 'critical' : a.severity === 'HIGH' ? 'warning' : 'info') as 'critical' | 'warning' | 'info',
  }));

  const cacheKey = buildCacheKey(ctx).join('|');
  const workspaceName = ctx.workspaceIds[0]
    ? await withTimeoutFallback(
      async (tx) => (await tx.workspace.findUnique({ where: { id: ctx.workspaceIds[0] }, select: { name: true } }))?.name ?? '',
      '',
    )
    : ctx.viewMode === 'all' ? 'All workspaces' : '';

  // L-2b + L-2c · money-visibility mask. When caller lacks visibility (STAFF),
  // every revenue/profit signal — including SEMANTIC leaks (sum / diff / ratio
  // / delta of things the STAFF may see) — is nulled BEFORE return so both
  // /dashboard and /api/dashboard/v1 consumers receive the masked shape.
  // Cache key discriminates by moneyVisible (buildCacheKey) so LEADER and
  // STAFF never cross-hit. See §2 rule 11: name-grep alone misses these.
  const mv = ctx.moneyVisible;
  const w6_commissionUsd: number | null = mv ? commissionUsd : null;
  const w6_roi1Avg: number | null = mv ? roi1Avg : null;                    // L-2c · ratio → commission via totalPay
  const w6_delta30dPct: number | null = mv ? commissionDeltaPct : null;    // L-2c · revenue trend
  const w6_byGateway: Record<GatewayBucket, number> | null = mv ? byGateway : null; // L-2c · sum = commissionUsd
  const w5_netProfitUsd: number | null = mv ? roi.netProfitUsd : null;
  const w5_marginPct: number | null = mv ? roi.marginPct : null;
  const w5_delta30dUsd: number | null = mv ? netProfitDeltaUsd : null;      // L-2c · absolute profit
  const w5_breakdown_commissionUsd: number | null = mv ? commissionUsd : null;
  const w5_breakdown_gatewayFeeUsd: number | null = mv ? gatewayFeeSum : null; // L-2c · revenue-side fee
  // Phase E (2026-08-07 · dọn Δ · A) · giá trị tuyệt đối kỳ trước cho Hero.
  //
  // W6 (2026-08-07): CÙNG HỆ. Cả `commissionUsd` (:988) và `commissionPrevUsd`
  // (:899) đều là all-status, phạm vi theo kỳ tương ứng (cur/prev). Không có
  // số hạng cumulative hay lệch kỳ. Phơi tuyệt đối ra UI = "commission thu về
  // kỳ trước" đúng nghĩa business. Điền khi ctx.compare && mv.
  const w6_prevCommissionUsd: number | null = ctx.compare && mv ? commissionPrevUsd : null;

  // W5 · FIX-E (2026-08-07): LUÔN null. Reviewer chỉ ra `netProfitPrev` (:942-945)
  // TRỘN 3 HỆ:
  //   commissionPrev (kỳ trước) − gwFeePrev (kỳ trước) − budget.totalPayUsd
  //   (LUỸ KẾ, :838 sumUsdBucket paymentsTotalUsd — comment :833 "SETTLED")
  //   − opCostUsd (KỲ HIỆN TẠI, không phải prev).
  // Nó CHỈ hợp lệ trong hiệu số: delta30dUsd = netProfitUsd − netProfitPrev
  // = (commissionUsd − gwFee) − (commissionPrev − gwFeePrev). `totalPayUsd`
  // và `opCostUsd` TRIỆT TIÊU (cùng số ở cả 2 vế) ⇒ Δ đúng. Phơi tuyệt đối
  // ra UI = số không định nghĩa được ("net profit kỳ trước" — sai; là kết
  // quả trung gian không tên). Vi phạm CANON §5.
  // Giữ field `prevNetProfitUsd: null` trong payload (R3 — Phase E đã ship
  // field này, consumer ngoài có thể đọc; xoá là breaking). UI đọc null =
  // không hiện phần "($Z)".
  // Muốn `netProfitPrev` thật cần `totalPayPrev` theo kỳ — chưa có bảng
  // lịch sử tiền (§4b). Thuộc Phase F/cockpit, KHÔNG phải fix nhỏ.
  const w5_prevNetProfitUsd: number | null = null;
  const monthlyMasked = mv ? monthly : monthly.map((m) => ({
    ...m, netProfitUsd: null, commissionUsd: null,
  }));
  const gatewayMasked = mv ? gatewayRows : gatewayRows.map((g) => ({
    ...g, grossUsd: null, feeUsd: null, netUsd: null,                      // L-2c · feeUsd nulled
  }));
  // TẦNG 1 (mv-gate) · STAFF mask · giữ ternary form `mv ? topProjects : {...}`
  // để guard rollup-pipeline test §(f) neo được literal object với `<field>: null`.
  // 🟥 L-2c · LUẬT: mọi field DOANH THU trên TopProjectRow phải null ở nhánh
  // STAFF (payload không được suy diễn được commission qua bất kỳ ±×÷ nào).
  // Cash (commissionUsd = RECEIVED) và Accrual (commissionAccrualUsd =
  // RECEIVED+APPROVED+PENDING) đều là doanh thu; accrual ⊇ cash ⇒ lộ accrual
  // = lộ cash lower-bound. roi1/pnlUsd/γ suy ra được commAccrual từ Total Pay
  // STAFF thấy → cùng nhóm mask (L-2c "derivable pair").
  const topProjectsMasked = mv ? topProjects : {
    ...topProjects,
    rows: topProjects.rows.map((r) => ({
      ...r,
      commissionUsd: null,
      commissionAccrualUsd: null,
      netCostPeriodUsd: null, // §HF-2 · D208 · rename (γ khai tử)
      roi1: null,
      pnlUsd: null,
    })),
  };

  // TẦNG 2 (Total Ads gate · HF-1 D207 vế ② · §HF-2 kế thừa) · totalAdsVisible=false
  // ⇒ netCostPeriodUsd + 2 số suy ra (roi1/pnlUsd) null. Trục orthogonal với
  // mv. buildCacheKey giữ segment `ta<0/1>` chống rò quyền chéo. Bản chất
  // gate KHÔNG đổi khi γ → netCost (cùng đại lượng "chi phí" của TopProjects).
  const topProjectsFinal = ctx.totalAdsVisible ? topProjectsMasked : {
    ...topProjectsMasked,
    rows: topProjectsMasked.rows.map((r) => ({
      ...r,
      netCostPeriodUsd: null, // §HF-2 · D208 · rename (γ khai tử)
      roi1: null,
      pnlUsd: null,
    })),
  };

  // B0.2 · payload contract (PLAN §6 R3 chỉ THÊM):
  //   preset → giữ NGUYÊN hình dạng cũ "MTD"/"30D"/... (không breaking).
  //   custom → "tfC:2026-08-01_2026-08-15" (giá trị MỚI, consumer cũ chưa
  //           gặp bao giờ vì chưa có custom trước Phase B).
  //   `timeframeCustom?` field MỚI — set khi custom để consumer đọc
  //           from/to không cần parse chuỗi "tfC:".
  // Narrow qua typeof + discriminant `kind` (TS tự narrow, không cast).
  const tf = ctx.timeframe;
  const tfSerialized: string = typeof tf === 'string' ? tf : timeframeCacheKey(tf);
  const timeframeCustom = typeof tf === 'object' && tf.kind === 'custom'
    ? { from: tf.from, to: tf.to }
    : undefined;

  // Phase D · compare block · chỉ compute khi ctx.compare === true.
  // Cumulative fields (Ads/Pay/tax/fee/netCost/unpaid) là snapshot-frozen
  // hiện tại — không có "kỳ trước" ở account-level → echo giá trị hiện tại
  // để giữ hình dạng MoneyBlock. Time-scoped fields (commission/ROI/pnl)
  // compute từ commissionPrev + expensePrev + budget.
  let compareBlock: DashboardV1Payload['compare'];
  if (ctx.compare) {
    // FIX-E-d (2026-08-08) · expensePrev + opCostPrevUsd đã hoist lên Promise.all
    // (:812) + compute vô điều kiện (:898-b). Dùng lại — KHÔNG await/compute
    // trùng (wiring-guard: 1 nguồn duy nhất, 2 nguồn cùng nghĩa sẽ drift).
    const commissionEarnedPrevUsd = commissionPrev.reduce((s, r) => s + commissionRowUsdPendingWithCtx(r, usdCtx), 0);
    const commissionReceivedPrevUsd = commissionPrev.reduce((s, r) => s + commissionRowUsdReceivedWithCtx(r, usdCtx), 0);
    const gatewayFeePrevUsd = commissionPrev.reduce((s, r) => s + gatewayFeeUsd(r), 0);
    // FIX-D (2026-08-07): mẫu số roiPrev vẫn dùng netCost/totalPay LUỸ KẾ
    // (cumulative frozen — không có prev-snapshot), giống mẫu số của kỳ hiện
    // tại. Δ giữa compare.roi* và money.roi* phản ánh Δ TỬ SỐ (commission kỳ
    // trước vs kỳ này), KHÔNG phải "ROI thật của kỳ trước". Trong hiển thị
    // hero, chỉ dùng pnlAccrual (tử số nhất quán) → an toàn.
    const roiPrev = computeRoiTerms({
      commissionUsd: commissionPrevUsd,
      totalPayUsd: budget.totalPayUsd,       // cumulative (§4b), không đổi theo kỳ
      gatewayFeeUsd: gatewayFeePrevUsd,
      opCostUsd: opCostPrevUsd,
      commissionEarnedUsd: commissionEarnedPrevUsd,
      commissionReceivedUsd: commissionReceivedPrevUsd,
      netCostUsd: budget.netCostUsd,          // cumulative
    });
    compareBlock = {
      range: ctx.prev,
      money: {
        // FIX-D (2026-08-07 · L-2c) · CUMULATIVE fields = null TƯỜNG MINH.
        // Nguồn GoogleAdsAccount.{spendTotalUsd,paymentsTotalUsd,balanceAmountUsd,...}
        // là snapshot luỹ kế frozen tại lastPaymentSyncAt — KHÔNG có bin lịch
        // sử theo kỳ. Echo giá trị hiện tại = tự sinh Δ = 0 giả, khẳng định
        // "Ads/Pay kỳ trước = kỳ này" trong khi nguồn không hỗ trợ. Null nói
        // thật "không suy ra được" (§5 luật ghép hệ + L-2c mask semantic leak).
        netCostWorkspaceUsd: null,
        totalPayUsd: null,
        taxFeeUsd: null,
        netCostUsd: null,
        unpaidUsd: null,
        unpaidRatioPct: null,
        unpaidEstimatedRows: null,
        // TIME-SCOPED — compute thật từ commissionPrev + expensePrev, mv guard.
        commissionEarnedUsd: mv ? commissionEarnedPrevUsd : null,
        commissionReceivedUsd: mv ? commissionReceivedPrevUsd : null,
        roiAccrual: mv ? roiPrev.roiAccrual : null,
        roiCash: mv ? roiPrev.roiCash : null,
        pnlAccrual: mv ? roiPrev.pnlAccrual : null,
        pnlCash: mv ? roiPrev.pnlCash : null,
      },
    };
  }

  return {
    workspaceId: ctx.activeWs,
    workspaceName,
    timeframe: tfSerialized,
    timeframeCustom,
    timeframeRange: ctx.range,
    granularity: ctx.granularity,
    role: ctx.role,
    viewMode: ctx.viewMode,
    currencyMode: 'usd',
    visibleCidCount: accounts.length,
    cachedAt: new Date().toISOString(),
    cacheKey,
    moneyVisible: mv,
    hero: {
      w6: {
        commissionUsd: w6_commissionUsd,
        roi1Avg: w6_roi1Avg,
        delta30dPct: w6_delta30dPct,
        byGateway: w6_byGateway,
        prevCommissionUsd: w6_prevCommissionUsd,
        // K2b v2 · D311 · 4 số kỳ prev + metadata range (compute LUÔN không
        // gate compare · null khi !mv · try/catch defensive fallback null).
        receivedUsd: w6ReceivedUsd,
        totalUsd: w6TotalUsd,
        approvedUsd: w6ApprovedUsd,
        pendingUsd: w6PendingUsd,
        prevRange: ctx.prev,
      },
      w5: {
        netProfitUsd: w5_netProfitUsd,
        marginPct: w5_marginPct,
        delta30dUsd: w5_delta30dUsd,
        breakdown: {
          commissionUsd: w5_breakdown_commissionUsd,
          totalPayUsd: budget.totalPayUsd,
          gatewayFeeUsd: w5_breakdown_gatewayFeeUsd,
          opCostUsd,
        },
        prevNetProfitUsd: w5_prevNetProfitUsd,
      },
    },
    sub: {
      w5: { netProfitUsd: w5_netProfitUsd, marginPct: w5_marginPct },
      // Phase E (2026-08-07 · dọn Δ · S3) — trước Phase E hard-code `delta30dPct: 0`
      // với UI SubTileW2/W3 tô XANH mọi lần render (>=0 = good). Nguồn
      // spendTotalUsd/paymentsTotalUsd trên GoogleAdsAccount là snapshot luỹ kế,
      // không có bảng lịch sử theo kỳ ⇒ khẳng định "không đổi vs kỳ trước" là bịa.
      // null = nói thật "không suy ra được". UI đổi sang render '—' + màu trung tính.
      // Types.ts SubTiles.w2/w3.delta30dPct đã nới `number → number | null`
      // (NGOẠI LỆ R3 CÓ CHỦ Ý — ghi PLAN §6 Phase E).
      w3: { totalPayUsd: budget.totalPayUsd, delta30dPct: null, source: 'MIXED' },
      w2: { netCostWorkspaceUsd, delta30dPct: null, activeCid: accounts.filter((a) => (a.computedStatus || a.status) === 'ACTIVE').length },
      // KHÔNG để field mồ côi (D215 GUARD).
    },
    // CANON §4 · canonical money block. New consumers read from here.
    money: {
      netCostWorkspaceUsd,
      totalPayUsd: budget.totalPayUsd,
      taxFeeUsd: budget.taxFeeUsd,
      netCostUsd: budget.netCostUsd,
      unpaidUsd: budget.unpaidUsd,
      unpaidRatioPct: budget.unpaidRatioPct,
      // REVIEW FIX-3 · số CID mà balanceAmountUsd = NULL, phần nợ của chúng
      // đang được ước tính từ (netCost − pay) của chính hàng. UI dùng để
      // hiện chip "N CID đang ước tính".
      unpaidEstimatedRows,
      commissionEarnedUsd: mv ? commissionEarnedUsd : null,
      commissionReceivedUsd: mv ? commissionReceivedUsd : null,
      roiAccrual: mv ? roi.roiAccrual : null,
      roiCash: mv ? roi.roiCash : null,
      pnlAccrual: mv ? roi.pnlAccrual : null,
      pnlCash: mv ? roi.pnlCash : null,
    },
    // Phase D · vắng khi compare=false (ctx.compare === false) ⇒ payload
    // không phình cho consumer không xin.
    ...(compareBlock ? { compare: compareBlock } : {}),
    w8_monthlyPL: monthlyMasked,
    // §K6-β3-b-2 · D226 · gate ExpenseChipsW13 tại embed site — null khi caller
    // không có permKey `expense`. Component thuần ExpenseChipsW13 nhận
    // `ExpenseBlock | null`, `if (!block) return null` (D226 GUARD).
    w13_expense: ctx.expenseVisible ? {
      totalUsd: expenseTotal,
      periodStart: ctx.range.from,
      periodEnd: ctx.range.to,
      byCategory: w13Chips,
    } : null,
    side: {
      tasks,
      cidRisk: riskAccounts(accounts, ctx.role),
      newProjects,
      teamActivity,
    },
    w10_gateway: gatewayMasked,
    w15_alerts: {
      ...alertBuckets,
      topThree: topAlerts,
    },
    w11_topProjects: topProjectsFinal,
    w17_strategyMatrix: matrix,
    dataHealth,
  };
}

// ─── Cached entry point ──────────────────────────────────────────────────

// unstable_cache requires a stable identity for the callback, so we cache the
// factory result outside per-request scope. Membership guard runs OUTSIDE the
// cached function (throw → skip cache) so a revoked user cannot serve a stale
// hit.
async function fetchUncached(ctx: Ctx): Promise<DashboardV1Payload> {
  return assemble(ctx);
}

export async function fetchDashboardData(
  session: Session,
  timeframe: TimeframeInput,
  tpMode: TopProjectsMode = 'AGGREGATE_DOMAIN',
  compare: boolean = false, // Phase D · default false ⇒ 13 consumer cũ KHÔNG phải sửa
): Promise<DashboardV1Payload> {
  const ctx = await buildContext(session, timeframe, tpMode, compare); // throws MembershipInactiveError → 403
  const key = buildCacheKey(ctx);
  const cached = unstable_cache(
    () => fetchUncached(ctx),
    key,
    { revalidate: 300, tags: [DASHBOARD_V1_BROAD_TAG, dashboardV1UserTag(ctx.userId)] },
  );
  return cached();
}
