// Dashboard v1 Phase B · payload shape (DATA_CONTRACT §3).
// Widget slug map: hero(w5,w6) · sub(w2,w3,w5,w9) · w8_monthlyPL · w13_expense
// · side(tasks,cidRisk,newProjects,teamActivity) · w10_gateway · w15_alerts
// · w11_topProjects · w17_strategyMatrix. See mockup_M11_v2.html for layout.

import type { TimeframeRange, TimeframeGranularity } from './timeframe';
import type { ViewMode } from '../view-mode';

// K11 (D95): thang 3 bậc quyền + SYSTEM (trạng thái đặc cách).
export type DashboardRole = 'SYSTEM' | 'FOUNDER' | 'LEADER' | 'STAFF';
export type DashboardCurrencyMode = 'native' | 'usd';

export type GatewayBucket = 'PAYPAL' | 'WISE' | 'PAYONEER' | 'CRYPTO' | 'UNKNOWN';
export type AlertBucket = 'critical' | 'warning' | 'info';

export type TopProjectsMode = 'AGGREGATE_DOMAIN' | 'DETAIL_REF';

export type HeroW6 = {
  // L-2b + L-2c · revenue fields nullable → null when caller lacks money
  // visibility. L-2c widened the mask past name-grep to cover semantic leaks:
  //   • byGateway  — sum of 4 buckets = commissionUsd
  //   • roi1Avg    — ratio × totalPay = commission (STAFF sees totalPay)
  //   • delta30dPct — reveals revenue trend/velocity
  // Consumers render '—' via fmtUsd/fmtPctSigned (both already null-safe).
  commissionUsd: number | null;
  roi1Avg: number | null;
  // Phase E (2026-08-07) · CƯƠNG di sản: tên field mang "30d" nhưng ngữ nghĩa
  // thật là "so với previousRange(kỳ đang chọn)" — cùng độ dài kỳ ĐANG chọn,
  // KHÔNG cố định 30 ngày. Nhãn UI đã sửa "vs kỳ trước". Đổi TÊN field thuộc
  // đợt breaking sau (PLAN §6 R3 chỉ THÊM).
  delta30dPct: number | null;
  byGateway: Record<GatewayBucket, number> | null;
  // Phase E (2026-08-07 · A) · giá trị tuyệt đối `commissionPrevUsd` (all-status)
  // — CÙNG HỆ với delta30dPct :933 (fetch-data.ts). Chỉ điền khi ctx.compare
  // (?cmp=1) VÀ mv (moneyVisible). Ngược lại null/vắng. UI (HeroBigW6) nối
  // vào dòng Δ gốc: "+X% vs kỳ trước ($Z)". KHÔNG dùng compare.money.commissionEarnedUsd
  // (hệ dồn tích, non-DECLINED) — khác hệ với Δ hero → ghép = vi phạm CANON §5.
  prevCommissionUsd?: number | null;
  // K2b v2 · D311 clarify D304 · 4 số widget Commission MỞ RỘNG hero W6.
  // Kỳ picker−1-tháng mặc định (D304 vế 1&2 · reuse commissionPrev hoisted
  // ở Promise.all fetch-data.ts:1147 · 0 fetch mới · 0 round-trip). Compute
  // LUÔN không gate `?cmp=1` (khác `prevCommissionUsd` chỉ khi ctx.compare)
  // — widget cần kỳ trước mặc định, không đợi user tick.
  //
  // Bọc try/catch defensive trong assemble compute (bài học K2b v1 crash) —
  // nếu 1 row bất thường (usdCtx invalid, saleRateVnd throw), 4 field null
  // fallback · UI ẩn 4 số phụ · commissionUsd cũ vẫn hiển thị.
  //
  // KHÔNG rename `commissionUsd` (backward-compat consumer
  // `analytics-hub/commission/page.tsx:154` giữ nguyên).
  // KHÔNG đẻ widget mới (RULE-3 · bài học K2b v1 rollback lần 5 · D311 GUARD).
  //
  // Enum literal đóng (schema.prisma:1420 · PENDING | APPROVED | DECLINED | RECEIVED):
  //   receivedUsd  = filter status='RECEIVED' → reduce grossAmount USD
  //   totalUsd     = reduce all-status grossAmount USD (alias commissionUsd cho kỳ prev)
  //   approvedUsd  = filter status='APPROVED' literal → reduce (NOT gộp với PENDING)
  //   pendingUsd   = filter status='PENDING'  literal → reduce (NOT gộp với APPROVED)
  //   prevRange    = ctx.prev (previousRange metadata cho nhãn kỳ "Tháng M/YYYY")
  //
  // Redact: `mv=false` (STAFF không tick commission) ⇒ 4 field null · UI ẩn.
  receivedUsd?: number | null;
  totalUsd?: number | null;
  approvedUsd?: number | null;
  pendingUsd?: number | null;
  prevRange?: Omit<TimeframeRange, 'fromDate' | 'toDate'>;   // FIX-3: strip Date (chống unstable_cache serialize trap · seam #4 · sibling of FIX-1 :344/:393 + cockpit/types.ts:31)
};

// Empty-state signal for widgets that render USD aggregates. When these
// counts are > 0 while the corresponding USD sum is 0, the UI knows to
// render a "some entries non-USD, see detail page" chip rather than a
// bare "$0" that reads like a bug. Payload feature-debt from Phase B:
// CommissionEntry/Expense have no per-row USD conversion, so non-USD
// rows contribute 0 to the aggregate. Fix planned for Dashboard v1.5.
export type DataHealth = {
  commissionEntriesTotal: number;
  commissionEntriesNonUsd: number;
  expenseEntriesTotal: number;
  expenseEntriesNonUsd: number;
};

export type HeroW5 = {
  // L-2b + L-2c · revenue/profit fields nullable → null when caller lacks money
  // visibility. L-2c additions:
  //   • delta30dUsd            — absolute USD net-profit delta
  //   • breakdown.gatewayFeeUsd — payment-gateway fee is a REVENUE-side cost
  //     (fee levied on commission withdrawn); leaking it hands a lower-bound
  //     on commissionUsd. totalPayUsd/opCostUsd remain (STAFF cost side).
  netProfitUsd: number | null;
  marginPct: number | null;
  // Phase E (2026-08-07) · CƯƠNG di sản: cùng lý do HeroW6.delta30dPct. Ngữ
  // nghĩa thật là "so với previousRange(kỳ đang chọn)". Đổi TÊN field thuộc
  // đợt breaking sau.
  delta30dUsd: number | null;
  breakdown: {
    commissionUsd: number | null;
    totalPayUsd: number;
    gatewayFeeUsd: number | null;
    opCostUsd: number;
  };
  // Phase E (2026-08-07 · A) · giá trị tuyệt đối `netProfitPrev` (fetch-data.ts:942)
  // — CÙNG HỆ legacy với delta30dUsd (:944 = netProfitUsd − netProfitPrev). Chỉ
  // điền khi ctx.compare VÀ mv. Ngược lại null/vắng. UI (HeroBigW5) nối vào
  // dòng Δ: "−$40k vs kỳ trước ($12k)". KHÔNG dùng compare.money.pnlAccrual
  // (hệ Accrual: commissionEarnedPrev − netCost − ..., khác 3 chỗ với legacy).
  prevNetProfitUsd?: number | null;
};

export type SubTiles = {
  // L-2b · w5 mini tile mirrors HeroW5 → both nullable together.
  w5: { netProfitUsd: number | null; marginPct: number | null };
  // Phase E (2026-08-07 · dọn Δ) — `delta30dPct` NỚI `number → number | null`.
  // NGOẠI LỆ R3 CÓ CHỦ Ý (ghi PLAN §6 · Phase E · dọn Δ): trước Phase E, cả
  // w2 và w3 đều hard-code `delta30dPct: 0` ở fetch-data.ts:1111-1112 vì
  // nguồn spendTotalUsd/paymentsTotalUsd là snapshot luỹ kế trên
  // GoogleAdsAccount, KHÔNG có bảng lịch sử theo kỳ. UI tô XANH (>=0) mọi
  // lần render ⇒ khẳng định "không đổi vs kỳ trước, ổn định" trong khi
  // chưa hề tính. Vi phạm L-2c (null cả số suy ra được). Nới lên `null` =
  // nói thật "không suy ra được". Hình dạng `number | null` đã tồn tại
  // sẵn ở `hero.w6.delta30dPct` (:26) — không đẻ khái niệm mới. Consumer
  // ngoài đọc `w2/w3.delta30dPct` cần guard `?? 0` hoặc render '—'.
  w3: { totalPayUsd: number; delta30dPct: number | null; source: 'PO_CARDS' | 'INVOICE' | 'MIXED' };
  w2: { netCostWorkspaceUsd: number; delta30dPct: number | null; activeCid: number };
};

export type MonthlyPLRow = {
  month: string; // 'YYYY-MM'
  // L-2b · profit + commission nullable per-row.
  netProfitUsd: number | null;
  commissionUsd: number | null;
  totalPayUsd: number;
  taxFeeUsd: number;
  opCostUsd: number;
};

export type ExpenseChip = { category: string; usd: number; ratio: number };

export type ExpenseBlock = {
  totalUsd: number;
  periodStart: string;
  periodEnd: string;
  byCategory: ExpenseChip[];
};

// §K6-β3-b-2 · D226 · permKey `expense` gate ExpenseChipsW13 tại embed site.
// null = caller không có quyền → widget không render (hidden panel, không empty).
export type ExpenseBlockOrNull = ExpenseBlock | null;

export type SideTask = {
  id: number;
  title: string;
  priority: 'HIGH' | 'MED' | 'LOW';
  assigneeName: string;
  dueAt: string | null;
  done: boolean;
};

export type CidRiskRow = {
  cid: string;
  loginEmail: string;
  currency: string;
  balanceNative: number;
  balanceUsd: number | null;
  status: string;
  reason: string;
};

export type NewProjectRow = {
  id: string;
  source: 'UPPROMOTE' | 'GOAFFPRO' | 'REWARDFUL' | string;
  offerName: string;
  landingDomain: string;
  payoutModel: string;
  payoutAmount: number | null;
  currency: string | null;
  discoveredAt: string;
};

export type TeamActivityRow = {
  employeeName: string;
  action: string;
  targetLabel: string;
  amountUsd?: number | null;
  at: string;
};

export type SideBlock = {
  tasks: SideTask[];
  cidRisk: CidRiskRow[];
  newProjects: NewProjectRow[];
  teamActivity: TeamActivityRow[];
};

export type GatewaySplitRow = {
  gateway: GatewayBucket;
  // L-2b + L-2c · grossUsd + netUsd + feeUsd nullable.
  // L-2c added feeUsd: it is the gateway fee on commission (revenue-side),
  // not an ads-cost fee — leaking it hands the same lower-bound.
  // sharePct kept (percentage-only, no absolute); count kept (row count).
  grossUsd: number | null;
  feeUsd: number | null;
  netUsd: number | null;
  count: number;
  sharePct: number;
};

export type AlertSummary = {
  critical: number;
  warning: number;
  info: number;
  topThree: Array<{ cid?: string; message: string; severity: AlertBucket }>;
};

export type TopProjectRow = {
  key: string;
  landingDomain: string;
  refCodes: string[];
  refCode?: string;
  // §HF-2 · D227 · D208 · đổi grain: hàng này chở CỘT KỲ (period diff) chứ
  // không phải luỹ kế cả đời. Đổi TÊN để không hai đại lượng tranh một tên
  // (D208 lớp bệnh). null khi kỳ có sao kê thiếu vế pay hoặc rate.
  totalPayPeriodUsd: number | null;
  // §HF-2 · D232 · D235 · nguồn = AccountStatementPeriod.
  // netCost(kỳ) = spendTotal + otherCost + adjustmentTotal + feesTotal (native)
  //   × convRateUsd đóng băng. null khi thiếu sao kê hoặc thiếu rate (D142).
  // Cluster γ (spend accrual per-day per-offer từ DailyRollupByOffer.costUsd)
  // đã KHAI TỬ ở §HF-2 (D207 vế ③ đóng). Gate `hasPermission('totalAds')`
  // giữ nguyên ở server.
  netCostPeriodUsd: number | null;
  // §HF-2 · V3 · truy ngược được (D244 GUARD "cơ chế đo đạc phải chuẩn").
  // Mỗi hàng phải chỉ ra được nó gồm bao nhiêu kỳ của bao nhiêu CID, và
  // có bao nhiêu CID thiếu sao kê.
  statementCidCount: number;      // số CID duy nhất góp vào hàng
  statementPeriodCount: number;   // số dòng (cid,year,month) đã cộng
  missingCidCount: number;        // số CID visible mà THIẾU sao kê trong kỳ
  // §HF-2 · D251/D253 · nhãn "đang chạy". null = hàng đã chốt (tháng qua
  // hết HOẶC mọi CID đều closedAt != null). Có giá trị = tháng đang chạy
  // của hàng (còn ít nhất 1 CID với closedAt=null và tháng đó chưa hết).
  runningMonth: { year: number; month: number } | null;
  // 🟥 CANON §5 · HAI cột hoa hồng — hệ TIỀN MẶT vs hệ DỒN TÍCH (R vòng SỬA 11/08).
  //   commissionUsd        = RECEIVED-only            → CASH (đã về ví). UI cột "Đã về".
  //   commissionAccrualUsd = RECEIVED+APPROVED+PENDING → ACCRUAL (gồm dự kiến).
  //     ROI-1 và Lãi/Lỗ TÍNH TRÊN CỘT ACCRUAL này (§HF-2 · cùng hệ mẫu netCostPeriodUsd
  //     — cùng trục kỳ D244 · không còn chéo hệ như γ per-ngày cũ).
  //     Xem fetch-data.ts queryTopProjects — cả 2 nhánh DETAIL_REF + AGGREGATE_DOMAIN.
  // Nghiệp vụ: Jason nhập hoa hồng PENDING trong tháng để theo dõi campaign/dự án/ref
  // (khớp N4 hai cột lãi 05/08). Gộp 1 cột là mất khả năng đó.
  //
  // L-2b + L-2c · commissionUsd + commissionAccrualUsd + roi1 + pnlUsd nullable.
  // L-2c closed the residual leak: STAFF sees totalPayPeriodUsd, so
  //   commission = pnlUsd + totalPayPeriodUsd = roi1 × totalPayPeriodUsd
  // — the derivable pair had to be masked too. commissionAccrualUsd ≥ commissionUsd
  // (superset) ⇒ lộ nó là lộ cả cash lower-bound ⇒ mask cùng nhóm.
  commissionUsd: number | null;
  commissionAccrualUsd: number | null;
  roi1: number | null;
  pnlUsd: number | null;
};

export type TopProjectsBlock = {
  mode: TopProjectsMode;
  rows: TopProjectRow[];
};

export type StrategyMatrixBlock = {
  rows: string[];
  cols: string[];
  cells: number[][];
  winners: Array<{ strategy: string; audience: string; roi: number; rank: 1 | 2 | 3 }>;
  dataAvailability: {
    totalCampaignsWithProfile: number;
    profileFilledRatio: number;
    lowDataWarning: boolean;
  };
} | null; // null when STAFF role (D17) — widget hidden

// CANON §4 · canonical money block (2026-08-06 money hotfix).
// New consumers should read from `money.*`.
// Revenue-side fields (commissionEarned/Received, roiAccrual/roiCash,
// pnlAccrual/pnlCash) are null-masked when moneyVisible = false — same L-2b
// pattern as HeroW5/HeroW6. Cost-side (Ads/Pay/tax/fee/netCost/unpaid) are
// visible to STAFF because payroll/gate systems already expose them.
export type MoneyBlock = {
  // D208 · HF-1 (23/08): tên mã hoá GRAIN + THÀNH PHẦN. Nhãn UI "Total Ads"
  // (GLOSSARY §1 v2) giữ nguyên — phân biệt grain là việc của code.
  netCostWorkspaceUsd: number; // Σ ga.netCostUsd (v2 · luỹ kế per-workspace)
  totalPayUsd: number;         // paymentsTotalUsd (independent source)
  taxFeeUsd: number;
  netCostUsd: number;          // = netCostWorkspaceUsd (compat với budget.netCostUsd)
  // CANON §4b · Σ max(0, balanceAmountUsd) per-row (REVIEW FIX-3).
  // Denominator for unpaidRatioPct stays netCostUsd.
  unpaidUsd: number;
  unpaidRatioPct: number;      // 100 × unpaid / netCost
  // REVIEW FIX-3 · số CID có balanceAmountUsd = NULL → nợ của chúng đang được
  // ước tính từ (netCost − pay) của chính hàng. UI hiển thị chip
  // "N CID đang ước tính" khi > 0 để người xem biết nguồn còn khuyết.
  unpaidEstimatedRows: number;
  commissionEarnedUsd: number | null;
  commissionReceivedUsd: number | null;
  roiAccrual: number | null;
  roiCash: number | null;
  pnlAccrual: number | null;
  pnlCash: number | null;
};

// FIX-D (2026-08-07) · CompareMoneyBlock — kiểu RIÊNG cho `compare.money`.
// 7 field cumulative (Ads/Pay/tax/fee/netCost/unpaid + estimatedRows) NULL
// TƯỜNG MINH vì nguồn `GoogleAdsAccount.*` là snapshot luỹ kế frozen tại
// `lastPaymentSyncAt`, KHÔNG có bin lịch sử theo kỳ. Echo giá trị hiện tại
// = tự sinh Δ = 0 giả (L-2c: null cả số suy ra được, không "derive dối").
// KHÔNG nới `MoneyBlock` (đang non-null) vì sẽ hạ an toàn kiểu toàn cục.
// 6 field time-scoped giữ nguyên hình dạng (`number | null` như MoneyBlock)
// vì compute thật từ commissionPrev + expensePrev (fetch-data.ts assemble).
//
// Lưu ý về roiPrev: mẫu số vẫn dùng netCost/totalPay LUỸ KẾ (cumulative,
// không có prev-snapshot), giống hệt mẫu số của kỳ hiện tại. Δ giữa
// compare.money.roi* và money.roi* phản ánh Δ tử số (hoa hồng kỳ trước vs
// kỳ này) — KHÔNG phải "ROI thật của kỳ trước".
export type CompareMoneyBlock =
  Omit<MoneyBlock, 'netCostWorkspaceUsd' | 'totalPayUsd' | 'taxFeeUsd' | 'netCostUsd'
    | 'unpaidUsd' | 'unpaidRatioPct' | 'unpaidEstimatedRows'>
  & {
    netCostWorkspaceUsd: null;
    totalPayUsd: null;
    taxFeeUsd: null;
    netCostUsd: null;
    unpaidUsd: null;
    unpaidRatioPct: null;
    unpaidEstimatedRows: null;
  };

export type DashboardV1Payload = {
  workspaceId: number | null;
  workspaceName: string;
  // B0.2 (2026-08-07 · timeframe v2) — HỢP ĐỒNG CÔNG KHAI (PLAN §6 R3).
  // Phase A: `timeframe: Timeframe` union preset. Phase B nới thành `string`
  // (widen) để mang cả custom range serialized theo `timeframeCacheKey`:
  //   preset → "MTD", custom → "tfC:2026-08-01_2026-08-15".
  // KHÔNG đổi type object — chỉ nới string set. Consumer cũ đọc `.timeframe`
  // vẫn hoạt động (grep 2026-08-07: 0 consumer switch `payload.timeframe`).
  // `timeframeCustom?` là field MỚI (thêm, không xoá cũ) để consumer mới đọc
  // rõ ràng, không phải parse chuỗi "tfC:".
  timeframe: string;
  timeframeCustom?: { from: string; to: string };
  timeframeRange: Omit<TimeframeRange, 'fromDate' | 'toDate'>;   // FIX-1: strip Date (chống unstable_cache serialize trap)
  // Timeframe v2 · CANON §B9 · 'DAY' = kỳ theo ngày (chỉ tin cột chi tiêu),
  // 'PERIOD' = kỳ theo tháng/quý (mở khoá hoa hồng + P&L). UI dùng để hiện
  // badge "kỳ theo ngày — hoa hồng/P&L tính theo tháng, xem ở kỳ Tháng/Quý".
  granularity: TimeframeGranularity;
  role: DashboardRole;
  viewMode: ViewMode;
  currencyMode: DashboardCurrencyMode;
  visibleCidCount: number;
  cachedAt: string;
  cacheKey: string;
  // L-2b + L-2c · true when caller role permits revenue/profit visibility
  // (SYSTEM/FOUNDER/LEADER; false for STAFF). When false, ALL derivable
  // revenue signals below are null:
  //   HeroW5.{netProfitUsd,marginPct,delta30dUsd,breakdown.commissionUsd,
  //           breakdown.gatewayFeeUsd}
  //   HeroW6.{commissionUsd,roi1Avg,delta30dPct,byGateway}
  //   MonthlyPLRow.{netProfitUsd,commissionUsd}
  //   GatewaySplitRow.{grossUsd,feeUsd,netUsd}
  //   TopProjectRow.{commissionUsd,commissionAccrualUsd,roi1,pnlUsd}
  // UI hides HeroBigW5/HeroBigW6/GatewaySplitW10/MonthlyPLBarsW8/SubTileW5 +
  // "Lãi/Lỗ" and "ROI-1" columns of TopProjectsW11.
  // L-3 will migrate this predicate to hasGrant(session,'money.profit.view').
  moneyVisible: boolean;

  hero: {
    w6: HeroW6;
    w5: HeroW5;
  };
  sub: SubTiles;
  // CANON §4 · canonical money block. See MoneyBlock JSDoc above.
  money: MoneyBlock;
  // Phase D (2026-08-07 · timeframe v2) — field MỚI, chỉ xuất khi user tick
  // "So với kỳ trước" (URL ?cmp=1 → ctx.compare = true). Vắng mặt khi tắt để
  // payload không phình cho consumer không xin.
  //
  // `compare.range` = `ctx.prev` (previousRange giữ đúng độ dài kỳ hiện tại,
  // đúng cả cho custom range).
  // `compare.money` = MoneyBlock của kỳ trước (cùng hình dạng với `money`).
  //
  // CANON §B9: nếu granularity = 'DAY', các số hoa hồng/P&L trong compare.money
  // vẫn có thể lệch cùng lý do như kỳ hiện tại — badge granularity đã cảnh báo.
  //
  // KHÔNG đổi ý nghĩa `hero.w5.delta30dUsd` / `hero.w6.delta30dPct` — đó là
  // delta CỐ ĐỊNH kỳ trước cùng độ dài (đã ship từ Phase A, có consumer).
  //
  // FIX-D (2026-08-07) · money là `CompareMoneyBlock` (khác `MoneyBlock`) — 7
  // field cumulative null tường minh; 6 field time-scoped giữ `number | null`.
  compare?: {
    range: Omit<TimeframeRange, 'fromDate' | 'toDate'>;   // FIX-1: same
    money: CompareMoneyBlock;
  };
  w8_monthlyPL: MonthlyPLRow[];
  // §K6-β3-b-2 · D226 · permKey `expense` gate ExpenseChipsW13 tại embed site.
  // null = caller không có quyền (D226 GUARD — component thuần, không tự đọc).
  w13_expense: ExpenseBlock | null;
  side: SideBlock;
  w10_gateway: GatewaySplitRow[];
  w15_alerts: AlertSummary;
  w11_topProjects: TopProjectsBlock;
  w17_strategyMatrix: StrategyMatrixBlock;
  dataHealth: DataHealth;
};
