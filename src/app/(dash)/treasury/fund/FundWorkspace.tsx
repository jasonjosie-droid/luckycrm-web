'use client';

// K4b · FUND UI/UX (D115 · D116) — 4 tầng dọc, gập/mở nhớ trạng thái, nhập kiểu sổ.
// K9a · V5 (D133b · §0.1e vế 3) — lối vào `/treasury/reconciliation` từ Tầng 3
// (Nạp ngân sách · đúng nơi tiền rời quỹ). Nhãn user đọc là "Đối soát ký quỹ",
// KHÔNG gõ đường dẫn vào nhãn (guard §0.1e neo điều này).
//
// Tầng 0 · KPI (không gập · D115)  → Số dư ròng · Đã góp · Đã rút · Còn giữ (của tôi) · Lãi/Lỗ kỳ
// Tầng 1 · Quỹ & Người (D69 + D116 · 5 cột tách bạch)
// Tầng 2 · Dòng tiền quỹ · 1 thẻ 2 tab (Góp quỹ | Rút tiền)
//          - Rút tiền = Expense(cat='Rút quỹ') (D115(1) · KHÔNG bảng mới)
//          - HAI LỚP QUYỀN (D116b): cửa Thêm = LEADER+ · ô chọn Người = FOUNDER+
// Tầng 3 · Nạp ngân sách · 6 cột cốt lõi (K3a-v2 đã dựng)
// Tầng 4 · Tổng hợp tháng · Rate + Chênh lệch (rút gọn) — 8 số hạng đầy đủ ở K9a
//
// [HARD] V6 (D115d) · gộp nợ K4 · chiều XANH cho Quỹ Giữ ở test kt-k4-fund-v2.
// [HARD] Chống cuộn ngang (V2) · hàng tổng TRÊN dữ liệu (V3) · nhập kiểu sổ (V5).

import { useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import './fund-workspace.css';
// K-TREASURY-FUND-V2-α (D383) · .tfv2-* class family — spec-parity restyle.
// Legacy fund-workspace.css (.th-*) stays imported+cohabiting (D383
// §LEGACY-CSS-COHABIT) — TopupFormModal + a few utility classes still use it.
import './treasury-fund-v2.css';
import { MSIcon, type MSIconName } from '@/components/shell/icons';
import PageFooter from '@/components/shell/PageFooter';
import { useCollapsedTiers, type TierDef } from './_client/useCollapsedTiers';
import TierAccordion, { TierToolbar } from './_client/TierAccordion';
import TopupFormModal from './_components/TopupFormModal';
import RateMatrixZone from './_components/RateMatrixZone';
import HoldingsPanel from './_components/HoldingsPanel';
import ProfitSplitPanel, { type ProfitSplitRow } from './_components/ProfitSplitPanel';
import ContributionLedger, { type ContributionRow, type FounderOption } from './_client/ContributionLedger';
import WithdrawalLedger, { type WithdrawalRow } from './_client/WithdrawalLedger';
import ExpenseLedger, { type ExpenseRow } from '@/components/treasury/ledger/ExpenseLedger';
// K5b · V5 · Bộ chọn kỳ CHUNG — RULE-3 · DÙNG LẠI DateRangePicker của /expenses.
// CẤM viết bản thứ hai (LUẬT MẸ). Component 'use client', pushRange URL, server
// re-render mọi số theo kỳ.
import DateRangePicker from '@/components/timeframe/DateRangePicker';
import { MONEY_LABELS } from '@/lib/field-registry';
// K-TOPUP-CRUD-α+ ε' (D354 · ζ round-1 fix · UI_LAW X-12): app-wide date
// formatter for rendered UI dates. Raw .slice(0,10) on ISO strings is BLOCKED
// by kt-ui-law G-07 (UI_LAW X-12 · "one date format for the whole app").
import { fmtDate } from '@/lib/format';

// K3a-v2 · 5 vế đợt nạp — giữ hình dạng cũ cho Tầng 3.
// K-TOPUP-CRUD-α+ δ (D354): affiliateOfferId nay nullable + thêm destinationAccountId
// (nơi giữ tiền · D058 · D041). Optional include: destinationAccount (id/kind/name/active)
// từ topupRepo.findById cho hiển thị chi tiết.
type Topup = {
  id: number;
  date: string;
  affiliateOfferId: number | null;
  destinationAccountId: number | null;
  destinationAccount?: { id: number; kind: string; name: string; active: boolean } | null;
  cid: string | null;
  accountType: string;
  amount: string;
  amountSource: string | null;
  currency: string;
  currencyId: number | null;
  rateVndPerUnit: string | null;
  status: string;
  paidBy: string | null;
  note: string | null;
};

// K-TOPUP-CRUD-α+ δ (D354 vế ii): nơi giữ tiền option shape from page.tsx server fetch.
type TreasuryAccountOpt = { id: number; kind: string; name: string; active: boolean };

type Summary = {
  totalContributionsUsd: number;
  totalExpensesUsd: number;
  totalTopupsUsd: number;
  totalCommissionsUsd: number;
  netBalanceUsd: number;
  // D142 · V1 · Tầng 0 KPI dùng VNĐ (Jason mở màn: 22M VNĐ hiện $0).
  totalContributionsVnd: number;
  totalExpensesVnd: number;
  totalTopupsVnd: number;
  totalCommissionsVnd: number;
  netBalanceVnd: number;
  byMonth: Array<{ month: string; contributionsUsd: number; expensesUsd: number; topupsUsd: number }>;
  currencyBreakdown: Record<string, { contributions: number; expenses: number; topups: number }>;
  topupsNonUsdByCurrency?: Record<string, number>;
  // D142 · V1 · counters cho các dòng KHÔNG quy được về VNĐ (badge cảnh báo · D127b).
  contributionsNonVndByCurrency?: Record<string, number>;
  expensesNonVndByCurrency?: Record<string, number>;
  topupsMissingVndRateCount?: number;
  commissionsNonVndByCurrency?: Record<string, number>;
};

type RateMatrixRow = {
  monthKey: string;
  accountType: string;
  currencyCode: string;
  rate: number | null;
  sourceMonth: string | null;
};

type CurrencyOpt = { id: number; code: string; name: string; decimals: number };
type OfferOpt = { id: number; offerName: string };

// K5b · V4 · P&L KỲ do server tính (widget Tầng 0). Bonus KHÔNG vào vế nào
// (D31b · R9) — cả ba vế đều đã lọc Bonus tại nguồn.
// D142 · V3 · thêm 2 cờ `hasCommissionData` + `hasOtherExpenseData` để Lãi/Lỗ
// đòi ĐỦ 3 vế mới ra số (trước đây dùng `hoặc` ⇒ có 1 vế là in P&L bịa · D127b).
type PnlPayload = {
  commissionsVnd: number;
  adsCostVnd: number;
  otherExpenseVnd: number;
  netVnd: number;
  hasAdsData: boolean;
  hasCommissionData: boolean;      // D142 · V3 · 0 unsold non-VND
  hasOtherExpenseData: boolean;    // D142 · V3 · 0 non-VND uncounted
  warnings: {
    commissionsUnsoldCount: number;
    expenseNonVndCount: number;
    expenseExcludedCount: number;
    adsUnclassifiedCidCount: number;
    adsMissingRateRowCount: number;
  };
};

type Props = {
  initialContributions: ContributionRow[];
  initialTopups: Topup[];
  initialWithdrawals: WithdrawalRow[];
  initialExpenses: ExpenseRow[];      // K4c · V4 · Expense(category ≠ 'Rút quỹ')
  initialSummary: Summary;
  initialRateMatrix: RateMatrixRow[];
  initialProfitSplits: ProfitSplitRow[];
  founders: FounderOption[];
  canManageContrib: boolean;   // FOUNDER+ · gác ProfitSplit
  currencies: CurrencyOpt[];
  accountTypes: string[];
  expenseCategories: string[]; // K4c · V4 · Taxonomy EXPENSE_CATEGORY
  affiliateOffers: OfferOpt[];
  // K-TOPUP-CRUD-α+ δ (D354 vế ii + D356): nơi giữ tiền list + client gate cho
  // inline "+ Tạo mới" (server-derived · ARCH §2.3 luật âm tối thượng: client
  // KHÔNG tự tính role, nhận boolean prop).
  treasuryAccounts: TreasuryAccountOpt[];
  canCreateTreasuryAccount: boolean;
  canWrite: boolean;           // LEADER+ · TREASURY_WRITE (D92)
  // §K6-β3-b-2 · D226 · permKey `expense` gate ExpenseLedger embed tại
  // Tầng 2. false ⇒ ẨN tab "Chi phí" khỏi TabList (D226 "hidden tab", không
  // "empty tab"). Prop truyền từ host page (D226 GUARD — component thuần).
  expenseVisible: boolean;
  currentUserId: number;       // K4b · D115c · localStorage key
  currentWorkspaceId: number | null; // K4b · D115c · localStorage key
  // K5b · V4 · V5 · props MỚI
  period: { from: string; to: string };
  contributionsInPeriod: ContributionRow[];   // D126b · subset TRONG KỲ
  pnl: PnlPayload;
  // K-TREASURY-FUND-V2-α (D383): route footer "Đồng bộ lần cuối" — server-
  // computed HH:MM:SS string (spec:441), avoids client/server hydration
  // mismatch from calling `new Date()` inside a 'use client' component.
  lastSyncTime: string;
};

const fmtVnd = (v: number | null | undefined) =>
  v == null ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');
// D142 · V1 · `fmtUsd` gỡ bỏ — Tầng 0 KPI Fund hiện toàn hệ VNĐ (D30a · CẤM
// trộn hệ). USD summary vẫn giữ trong CashFlowSummary cho consumer khác (e.g.
// /api/treasury/summary), nhưng KPI Tầng 0 không hiển thị USD.

// K4b · Tầng khai DẠNG DỮ LIỆU (guard b1 · D115c)
// K-TREASURY-FUND-V2-α (D383): tier-3-topup defaultCollapsed true→false —
// spec DC state `open: { t1:true, t2:true, t3:true, t4:false }` (baked
// Treasury Fund v2.dc.html script). First-visit default only; localStorage
// per-(user,workspace) override (D115c, useCollapsedTiers.ts) still wins on
// repeat visits — purely a PRESENTATION default, 0 behavior/permission change.
// K-TREASURY-FUND-V2-HF-α (V-8): 4 tier titles must carry the "Tầng N ·" prefix
// per spec:221/322/400/461. Prior labels drifted from Treasury Fund v2 spec —
// worker HF re-anchors them exactly to spec text so probe assertions + Jason's
// "100% main body" phán are honored.
// K-TREASURY-FUND-V2-HF-α V-5 helper: "YYYY-MM-DD" → "DD/MM/YYYY" for the
// compact date-range pill trigger text (spec:213). Kept inline (5 lines) to
// avoid a shared-lib touch for a one-call site.
function fmtRangeDDMMYYYY(iso: string): string {
  if (!iso || typeof iso !== 'string' || iso.length < 10) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const TIER_DEFS: TierDef[] = [
  { id: 'tier-0-kpi',       label: 'KPI · Dải chỉ số',        pinned: true },
  { id: 'tier-1-holdings',  label: 'Tầng 1 · Quỹ & Người', defaultCollapsed: false },
  { id: 'tier-2-flow',      label: 'Tầng 2 · Dòng Tiền Quỹ', defaultCollapsed: false },
  { id: 'tier-3-topup',     label: 'Tầng 3 · Nạp Ngân Sách', defaultCollapsed: false },
  { id: 'tier-4-summary',   label: 'Tầng 4 · Rate/Tháng',    defaultCollapsed: true },
];

// D142 · V4 · KPI Tầng 0 khai BẰNG DỮ LIỆU (§0.1e · di dời được · D133b · Jason
// yêu cầu L79). Thêm/bớt/đổi thứ tự ô = SỬA MỘT DÒNG. 5 ô cùng hệ VNĐ (V1 · fix
// bệnh "$0 cho quỹ 22M VNĐ"). Nhãn hệ + nhãn kỳ là THUỘC TÍNH BẢNG KHAI, không
// phải chữ rải trong JSX (D126c · nhãn đặt ở NHÓM, không ở từng số).
// [HARD] CẤM: hardcode `/slug` trong render · CẤM gõ đường dẫn vào nhãn/tooltip.
type KpiRenderCtx = {
  summary: Summary;
  totalWithdrawnVnd: number;
  conGiuOfMe: number | null;
  pnl: PnlPayload;
  period: { from: string; to: string };
};
// K-TREASURY-FUND-V2-α (D383): mở rộng KpiDef với `icon`/`tone`/`barPercent`
// cho spec-parity headline card (main article ×5 · spec:141-177) — GIỮ
// nguyên kỷ luật data-driven (feedback_fund_kpi_data_driven_kpi_defs):
// value computation (`render`) KHÔNG đổi 1 dòng, chỉ thêm field trình bày.
// Thêm/bớt/đổi thứ tự ô = SỬA MỘT DÒNG vẫn đúng — vế③ dễ mở rộng.
type KpiTone = 'net' | 'contrib' | 'withdraw' | 'held' | 'pnl';
type KpiDef = {
  id: string;
  label: string;
  system: 'vnd' | 'usd';               // D30a · nhãn hệ (nhóm nói · không tag từng số)
  period: 'cumulative' | 'in-period';  // D126 · luỹ kế vs theo kỳ (kỳ KHÔNG cắt Quỹ Giữ)
  icon: MSIconName;                    // spec:142/151/157/163/169
  tone: KpiTone;                       // chọn .tfv2-kpi-card--<tone> + --tf-kpi-<tone>-*
  render: (ctx: KpiRenderCtx) => ReactNode;
  /** 0-100 · chỉ 3 ô giữa (contrib/withdraw/held) có progress bar — spec:154/160/166.
   *  Cơ sở: Đã góp = mẫu số 100% (spec cũng lấy Đã góp làm ô đầy) — thuần TRÌNH
   *  BÀY, không phải công thức nghiệp vụ mới (④ không đổi hình dạng dữ liệu). */
  barPercent?: (ctx: KpiRenderCtx) => number | null;
};

function pct(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.max(0, Math.min(100, (Math.abs(part) / whole) * 100));
}

const KPI_DEFS: KpiDef[] = [
  {
    id: 'so-du-rong',
    label: 'Số dư ròng',
    system: 'vnd',
    period: 'cumulative',
    icon: 'account_balance',
    tone: 'net',
    // D142 · V1 · công thức GIỮ NGUYÊN (④): netBalanceVnd đã tính ở server (fund-kpi-vnd.mjs).
    render: (c) => fmtVnd(c.summary.netBalanceVnd),
  },
  {
    id: 'da-gop',
    label: 'Đã góp',
    system: 'vnd',
    period: 'cumulative',
    icon: 'savings',
    tone: 'contrib',
    render: (c) => fmtVnd(c.summary.totalContributionsVnd),
    barPercent: () => 100,
  },
  {
    id: 'da-rut',
    label: 'Đã rút',
    system: 'vnd',
    period: 'cumulative',
    icon: 'output',
    tone: 'withdraw',
    render: (c) => fmtVnd(c.totalWithdrawnVnd),
    barPercent: (c) => pct(c.totalWithdrawnVnd, c.summary.totalContributionsVnd),
  },
  {
    id: 'con-giu-cua-toi',
    label: 'Còn giữ (của tôi)',
    system: 'vnd',
    period: 'cumulative',
    icon: 'account_balance_wallet',
    tone: 'held',
    render: (c) => (c.conGiuOfMe == null ? '—' : fmtVnd(c.conGiuOfMe)),
    barPercent: (c) => (c.conGiuOfMe == null ? null : pct(c.conGiuOfMe, c.summary.totalContributionsVnd)),
  },
  {
    id: 'lai-lo-ky',
    label: 'Lãi/Lỗ kỳ',
    system: 'vnd',
    period: 'in-period',
    icon: 'trending_up',
    tone: 'pnl',
    // D142 · V3 · ĐỦ 3 vế mới ra số (`hoặc` → `và`). Mặt DƯƠNG E17: đủ 3 ⇒ VẪN ra
    // số bình thường. Thiếu vế nào ⇒ nêu TÊN vế thiếu (không phải chữ chung chung).
    render: (c) => {
      const missing: string[] = [];
      if (!c.pnl.hasAdsData) missing.push(MONEY_LABELS.adsCost.label);
      if (!c.pnl.hasCommissionData) missing.push('Commission');
      if (!c.pnl.hasOtherExpenseData) missing.push('Chi phí khác');
      if (missing.length > 0) {
        return (
          <span className="muted" style={{ fontStyle: 'italic', fontSize: 12 }} title={`D127b · thiếu vế: ${missing.join(' · ')}`}>
            chưa đủ dữ liệu · thiếu: {missing.join(', ')}
          </span>
        );
      }
      const netVnd = c.pnl.netVnd;
      const sign = netVnd > 0 ? '+' : '';
      return (
        <span className={netVnd < 0 ? 'tfv2-value-neg' : (netVnd > 0 ? 'tfv2-value-pos' : undefined)}>
          {sign}{fmtVnd(netVnd)}
        </span>
      );
    },
  },
];

export default function FundWorkspace({
  initialContributions,
  initialTopups,
  initialWithdrawals,
  initialExpenses,
  initialSummary,
  initialRateMatrix,
  initialProfitSplits,
  founders,
  canManageContrib,
  currencies,
  accountTypes,
  expenseCategories,
  affiliateOffers,
  treasuryAccounts,
  canCreateTreasuryAccount,
  canWrite,
  expenseVisible,
  currentUserId,
  currentWorkspaceId,
  period,
  contributionsInPeriod,
  pnl,
  lastSyncTime,
}: Props) {
  const [contributions, setContributions] = useState(initialContributions);
  const [topups, setTopups] = useState(initialTopups);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>(initialWithdrawals);
  const [expenses, setExpenses] = useState<ExpenseRow[]>(initialExpenses);
  const [summary] = useState(initialSummary);
  const [rateMatrix] = useState(initialRateMatrix);
  const [profitSplits, setProfitSplits] = useState<ProfitSplitRow[]>(initialProfitSplits);
  // K-TREASURY-FUND-V2-HF-α V-5: compact date-range pill trigger + expandable
  // form panel. Spec:210-216 shows CLOSED state only (calendar_month · range
  // text in Geist Mono · expand_more chevron). OPEN state unspecified → reuse
  // existing DateRangePicker form unchanged (D241/D269 preserved · URL param
  // push behavior intact).
  const [dateRangeOpen, setDateRangeOpen] = useState(false);

  // §K6-β3-b-2 · D226 · union giữ đủ 3 tab để logic khớp không đổi; khi
  // !expenseVisible tab 'expense' bị ẨN khỏi TabList (không empty tab)
  // ⇒ setFlowTab('expense') không có đường bấm được cho STAFF/LEADER
  // thiếu quyền. Guard neo dòng render `{expenseVisible && ...}`.
  const [flowTab, setFlowTab] = useState<'contrib' | 'withdraw' | 'expense'>('contrib');
  const [showTopupForm, setShowTopupForm] = useState(false);
  // K-TOPUP-CRUD-α+ δ (D354 vế i): edit + delete state cho Topup rows.
  //   editingTopup !== null ⇒ TopupFormModal render trong mode='edit', preload từ initialRow.
  //   deletingTopup !== null ⇒ DeleteConfirmModal render (D092 CẤM window.confirm).
  const [editingTopup, setEditingTopup] = useState<Topup | null>(null);
  const [deletingTopup, setDeletingTopup] = useState<Topup | null>(null);
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupError, setTopupError] = useState<string | null>(null);
  const router = useRouter();

  const { collapsed, toggle, collapseAll, expandAll } = useCollapsedTiers(
    TIER_DEFS,
    currentUserId,
    currentWorkspaceId,
  );

  // Tầng 0 KPI · "Còn giữ (của tôi)" = Quỹ Giữ(currentUser) − Đã rút(currentUser).
  // K4c · D117 · nay Quỹ Giữ cộng thêm Σ Expense(isPersonalAdvance, paidByUserId=me).
  // KHÔNG dùng để hạch toán — chỉ hiện KPI. Bảng chi tiết ở Tầng 1.
  const conGiuOfMe = useMemo(() => {
    const meFounder = founders.find((f) => f.id === currentUserId);
    if (!meFounder) return null;
    const meContribVnd = contributions.reduce((s, c) => {
      if (c.contributorUserId !== currentUserId) return s;
      if ((c.currency || 'VND').toUpperCase() !== 'VND') return s;
      const n = Number(c.amount);
      return Number.isFinite(n) ? s + n : s;
    }, 0);
    const meProfitVnd = profitSplits.reduce((s, p) => {
      if (p.contributorUserId !== currentUserId) return s;
      if (!p.toCapital) return s;
      const n = Number(p.amount);
      return Number.isFinite(n) ? s + n : s;
    }, 0);
    const meAdvanceVnd = expenses.reduce((s, e) => {
      if (!e.isPersonalAdvance) return s;
      if (e.paidByUserId !== currentUserId) return s;
      if ((e.currency || 'VND').toUpperCase() !== 'VND') return s;
      const n = Number(e.amount);
      return Number.isFinite(n) ? s + n : s;
    }, 0);
    // V3b · ưu tiên paidByUserId cho withdrawals; fallback nameKey cho dòng cũ.
    const nameKey = meFounder.name.trim().toLowerCase();
    const meWithdrawVnd = withdrawals.reduce((s, w) => {
      if ((w.currency || 'VND').toUpperCase() !== 'VND') return s;
      const hasId = w.paidByUserId != null;
      const matches = hasId
        ? w.paidByUserId === currentUserId
        : String(w.paidBy || '').trim().toLowerCase() === nameKey;
      if (!matches) return s;
      const n = Number(w.amount);
      return Number.isFinite(n) ? s + n : s;
    }, 0);
    return meContribVnd + meProfitVnd + meAdvanceVnd - meWithdrawVnd;
  }, [contributions, profitSplits, expenses, withdrawals, founders, currentUserId]);

  const totalWithdrawnVnd = useMemo(() => {
    let s = 0;
    for (const w of withdrawals) {
      if ((w.currency || 'VND').toUpperCase() !== 'VND') continue;
      const n = Number(w.amount);
      if (Number.isFinite(n)) s += n;
    }
    return s;
  }, [withdrawals]);

  // K5b · V5 · D126 · CẮT KỲ ở CLIENT cho Tầng 2/3 — chỉ VIEW filter, KHÔNG đụng
  // Holdings (D69 luỹ kế). Ledger nhập mới vẫn thêm được ngoài kỳ (default range
  // 12 tháng bao trọn today) nhờ setContributions/setWithdrawals/setExpenses
  // đồng bộ; view sẽ thấy dòng mới nếu date trong kỳ, không thấy nếu ngoài kỳ.
  const inPeriodDate = (raw: string | Date | null | undefined): boolean => {
    if (!raw) return false;
    const s = typeof raw === 'string' ? raw : raw.toISOString();
    const d = s.slice(0, 10);
    return d >= period.from && d <= period.to;
  };
  const contributionsInPeriodView = useMemo(
    () => contributions.filter((c) => inPeriodDate((c as { date?: string }).date ?? null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contributions, period.from, period.to],
  );
  const withdrawalsInPeriodView = useMemo(
    () => withdrawals.filter((w) => inPeriodDate(w.date ?? null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [withdrawals, period.from, period.to],
  );
  const expensesInPeriodView = useMemo(
    () => expenses.filter((e) => inPeriodDate(e.date ?? null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expenses, period.from, period.to],
  );
  const topupsInPeriodView = useMemo(
    () => topups.filter((t) => inPeriodDate(t.date ?? null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topups, period.from, period.to],
  );

  function onTopupCreated(row: unknown) {
    setTopups((prev) => [row as Topup, ...prev]);
    // K-TOPUP-CRUD-α+ δ (D355): rate giá vốn recompute live — reload rateMatrix
    // + P&L widgets from server after any Topup write.
    router.refresh();
  }

  // K-TOPUP-CRUD-α+ δ (D354 vế i): edit-mode success — swap row in local state
  // (instant UI) + router.refresh() for rateMatrix recompute (D355 accepted drift).
  function onTopupUpdated(row: unknown) {
    const updated = row as Topup;
    setTopups((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    router.refresh();
  }

  // K-TOPUP-CRUD-α+ δ (D354 vế i): delete flow — fetch DELETE, local remove,
  // router.refresh. D092: no window.confirm — DeleteConfirmModal handles the ask.
  async function confirmDeleteTopup() {
    if (!deletingTopup) return;
    setTopupBusy(true);
    setTopupError(null);
    try {
      const res = await fetch(`/api/treasury/topup/${deletingTopup.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) {
        setTopupError(j.error || 'Lỗi xoá');
        return;
      }
      setTopups((prev) => prev.filter((t) => t.id !== deletingTopup.id));
      setDeletingTopup(null);
      router.refresh();
    } catch (e) {
      setTopupError(e instanceof Error ? e.message : String(e));
    } finally {
      setTopupBusy(false);
    }
  }

  const kpiCtx: KpiRenderCtx = { summary, totalWithdrawnVnd, conGiuOfMe, pnl, period };

  return (
    <div className="tfv2-page tfv2-root" data-page="treasury-fund-v2">
      {/* Header — H1 "Tổng Quỹ" (drop legacy "Treasury · " prefix per spec:128) +
          3-node breadcrumb (spec:129-132) + Mở tất cả/Gập tất cả toolbar (spec:135-138). */}
      <header className="tfv2-header">
        <div>
          {/* HF-α V-4: remove ExplainButton — spec:126-137 header block has H1 + breadcrumb only, no tooltip button */}
          <h1 className="tfv2-h1">Tổng Quỹ</h1>
          <div className="tfv2-breadcrumb">
            <span>Treasury › Fund</span>
            <span className="tfv2-breadcrumb-pill">Founder</span>
            <span>hệ VNĐ</span>
          </div>
        </div>
        <TierToolbar onExpandAll={expandAll} onCollapseAll={collapseAll} />
      </header>

      {/* D142 · V4 · Tầng 0 KPI KHAI BẰNG DỮ LIỆU (§0.1e · di dời được) — plain
          wrapper (KHÔNG TierAccordion/section): assertion A08 đếm main
          section = 4 (chỉ Tầng 1-4); 5 KPI card render <article> trực tiếp
          (A07 main article = 5). Nhãn hệ + nhãn kỳ là THUỘC TÍNH trong
          KPI_DEFS, không phải chữ rải trong JSX (D126c). */}
      <div className="tfv2-kpi-row">
        {KPI_DEFS.map((def) => {
          const barPct = def.barPercent ? def.barPercent(kpiCtx) : null;
          return (
            <article
              key={def.id}
              className={'tfv2-kpi-card tfv2-kpi-card--' + def.tone}
              title={def.period === 'in-period' ? `Kỳ ${period.from} → ${period.to} · CHỈ ô này theo kỳ` : undefined}
            >
              <span className="tfv2-kpi-label">
                <MSIcon name={def.icon} size={14} className={'tfv2-kpi-icon--' + def.tone} />
                {def.label}
                {def.period === 'in-period' && <span className="tfv2-kpi-pill">trong kỳ</span>}
              </span>
              <span className="tfv2-kpi-value">{def.render(kpiCtx)}</span>
              {barPct != null && (
                <div className="tfv2-kpi-bar-track">
                  <div className={'tfv2-kpi-bar-fill v2grow tfv2-kpi-bar-fill--' + def.tone} style={{ width: `${barPct}%` }} />
                </div>
              )}
              {/* Số dư ròng + Lãi/Lỗ kỳ mang sparkline trang trí (spec:145-148/170-173) —
                  KHÔNG phải chuỗi dữ liệu lịch sử thật (0 query thêm · vế⑥), thuần hiệu
                  ứng thị giác giống hệt hình dạng spec. */}
              {def.tone === 'net' && (
                <svg viewBox="0 0 200 26" preserveAspectRatio="none" className="tfv2-kpi-spark" aria-hidden="true">
                  <polygon points="0,20 33,17 66,19 99,13 132,15 165,8 200,5 200,26 0,26" className="tfv2-spark-net-fill" opacity="0.7" />
                  <polyline points="0,20 33,17 66,19 99,13 132,15 165,8 200,5" className="tfv2-spark-net-stroke" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {def.tone === 'pnl' && (
                <svg viewBox="0 0 200 26" preserveAspectRatio="none" className="tfv2-kpi-spark" aria-hidden="true">
                  <polygon points="0,18 33,20 66,14 99,16 132,10 165,12 200,6 200,26 0,26" className="tfv2-spark-pnl-fill" opacity="0.6" />
                  <polyline points="0,18 33,20 66,14 99,16 132,10 165,12 200,6" className="tfv2-spark-pnl-stroke" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </article>
          );
        })}
      </div>

      {/* Cấu thành Lãi/Lỗ kỳ — công thức Commission − Ads Cost − Chi phí khác = Lãi/Lỗ (spec:178-209) */}
      <div className="tfv2-formula">
        <div className="tfv2-formula-head">
          <span className="tfv2-formula-icon"><MSIcon name="functions" size={15} /></span>
          <span className="tfv2-formula-title">Cấu thành Lãi/Lỗ kỳ</span>
          {pnl.warnings.commissionsUnsoldCount > 0 && (
            <span className="tfv2-formula-warn"><MSIcon name="warning" size={13} />{pnl.warnings.commissionsUnsoldCount} commission chưa bán</span>
          )}
        </div>
        <div className="tfv2-formula-row">
          <div className="tfv2-formula-term">
            <span className="tfv2-formula-term-label"><span className="tfv2-formula-dot tfv2-formula-dot--commission" />Commission</span>
            <span className="tfv2-formula-term-val">{pnl.hasCommissionData ? fmtVnd(pnl.commissionsVnd) : <span className="muted italic">chưa tính được</span>}</span>
            <span className="tfv2-formula-term-meta">accrual · trong kỳ</span>
          </div>
          <span className="tfv2-formula-op">−</span>
          <div className="tfv2-formula-term">
            <span className="tfv2-formula-term-label"><span className="tfv2-formula-dot tfv2-formula-dot--adscost" />{MONEY_LABELS.adsCost.label}</span>
            <span className="tfv2-formula-term-val">{pnl.hasAdsData ? fmtVnd(pnl.adsCostVnd) : <span className="muted italic">chưa có tỷ giá</span>}</span>
            <span className="tfv2-formula-term-meta">
              {pnl.warnings.adsUnclassifiedCidCount > 0 && `${pnl.warnings.adsUnclassifiedCidCount} CID chưa gán Loại TK`}
              {pnl.warnings.adsMissingRateRowCount > 0 && ` · ${pnl.warnings.adsMissingRateRowCount} tháng thiếu tỷ giá`}
            </span>
          </div>
          <span className="tfv2-formula-op">−</span>
          <div className="tfv2-formula-term">
            <span className="tfv2-formula-term-label"><span className="tfv2-formula-dot tfv2-formula-dot--otherexp" />Chi phí khác</span>
            <span className="tfv2-formula-term-val">{pnl.hasOtherExpenseData ? fmtVnd(pnl.otherExpenseVnd) : <span className="muted italic">chưa tính được</span>}</span>
            <span className="tfv2-formula-term-meta">
              {pnl.warnings.expenseNonVndCount > 0 && `${pnl.warnings.expenseNonVndCount} chi phí ngoài VNĐ`}
              {pnl.warnings.expenseExcludedCount > 0 && ` · ${pnl.warnings.expenseExcludedCount} chi loại khỏi quỹ`}
            </span>
          </div>
          <span className="tfv2-formula-op tfv2-formula-eq">=</span>
          <div className="tfv2-formula-result">
            <span className="tfv2-formula-result-label">Lãi/Lỗ kỳ</span>
            <span className="tfv2-formula-result-val">
              {pnl.hasAdsData && pnl.hasCommissionData && pnl.hasOtherExpenseData
                ? `${pnl.netVnd > 0 ? '+' : ''}${fmtVnd(pnl.netVnd)}`
                : <span className="muted italic" style={{ fontSize: 14 }}>chưa đủ dữ liệu</span>}
            </span>
            <span className="tfv2-formula-result-meta">
              {pnl.hasCommissionData && pnl.commissionsVnd > 0
                ? `margin ${((pnl.netVnd / pnl.commissionsVnd) * 100).toFixed(1)}%`
                : ' '}
            </span>
          </div>
        </div>
      </div>

      {/* K5b · V5 · D125f · D126c · BỘ CHỌN KỲ đặt NGAY TRONG VÙNG NÓ ĐIỀU KHIỂN
          (giữa vùng luỹ kế Tầng 1 và vùng "chảy" Tầng 2/3/4). Vị trí tự nói phạm
          vi — không tag từng số. DÙNG LẠI DateRangePicker của /expenses (RULE-3).
          `<div>` KHÔNG `<section>` — giữ đúng A08 main section=4 (chỉ Tầng 1-4). */}
      {/* HF-α V-5 · compact pill trigger (spec:210-216) + expandable panel with
          existing DateRangePicker (D241/D269 preserved). CLOSED state matches
          spec 1:1: calendar_month + range text Geist Mono + expand_more. */}
      <div className="tfv2-daterange-strip">
        <div className="tfv2-daterange-pill-wrap">
          <button
            type="button"
            className="tfv2-daterange-pill-trigger"
            onClick={() => setDateRangeOpen((v) => !v)}
            aria-expanded={dateRangeOpen}
            aria-controls="tfv2-daterange-panel"
            aria-label={dateRangeOpen ? 'Đóng bộ chọn kỳ' : 'Mở bộ chọn kỳ'}
          >
            <span className="tfv2-daterange-icon"><MSIcon name="calendar_month" size={15} /></span>
            <span className="tfv2-daterange-range-text">{fmtRangeDDMMYYYY(period.from)} → {fmtRangeDDMMYYYY(period.to)}</span>
            <MSIcon name="expand_more" size={14} className={dateRangeOpen ? 'tfv2-daterange-chev--open' : undefined} />
          </button>
          {dateRangeOpen && (
            <div id="tfv2-daterange-panel" className="tfv2-daterange-panel">
              <DateRangePicker initialFrom={period.from} initialTo={period.to} />
            </div>
          )}
        </div>
        <span className="tfv2-daterange-scope">áp cho Tầng 2 · 3 · 4 và ô &quot;Lãi/Lỗ kỳ&quot;</span>
      </div>

      {/* Tầng 1 · Quỹ & Người */}
      <TierAccordion
        tier={TIER_DEFS[1]}
        collapsed={collapsed[TIER_DEFS[1].id]}
        onToggle={toggle}
        icon="group"
        iconVariant={1}
        meta="luỹ kế · không cắt kỳ"
      >
        <HoldingsPanel
          contributions={contributions.map((c) => ({
            contributorUserId: c.contributorUserId,
            amount: c.amount,
            currency: c.currency,
          }))}
          profitSplits={profitSplits.map((p) => ({
            contributorUserId: p.contributorUserId,
            amount: p.amount,
            toCapital: p.toCapital,
          }))}
          personalAdvances={expenses.map((e) => ({
            paidByUserId: e.paidByUserId,
            amount: e.amount,
            currency: e.currency,
            isPersonalAdvance: e.isPersonalAdvance,
          }))}
          withdrawals={withdrawals.map((w) => ({
            paidBy: w.paidBy,
            paidByUserId: w.paidByUserId,
            amount: w.amount,
            currency: w.currency,
          }))}
          founders={founders}
          contributionsInPeriod={contributionsInPeriod.map((c) => ({
            contributorUserId: c.contributorUserId,
            amount: c.amount,
            currency: c.currency,
          }))}
          period={period}
        />

        {/* ProfitSplit đứng cạnh HoldingsPanel — cùng tầng "Quỹ & Người" · spec:305-316 */}
        <div className="tfv2-subblock">
          <div className="tfv2-subblock-head">
            <span className="tfv2-subblock-title">Chia lãi tháng × người</span>
            <span className="tfv2-subblock-meta">FOUNDER+ quản lý</span>
          </div>
          <ProfitSplitPanel
            initialRows={profitSplits}
            founders={founders}
            canManage={canManageContrib}
            onRowsChange={setProfitSplits}
          />
        </div>
      </TierAccordion>

      {/* Tầng 2 · Dòng tiền quỹ · 3 tab (K4c · D117 thêm Chi phí) */}
      <TierAccordion tier={TIER_DEFS[2]} collapsed={collapsed[TIER_DEFS[2].id]} onToggle={toggle} icon="sync_alt" iconVariant={2}>
        <div className="tfv2-tabs" role="tablist" aria-label="Dòng tiền quỹ">
          <button
            type="button"
            role="tab"
            aria-selected={flowTab === 'contrib'}
            data-selected={flowTab === 'contrib' ? 'true' : 'false'}
            className={'tfv2-tab' + (flowTab === 'contrib' ? ' active' : '')}
            onClick={() => setFlowTab('contrib')}
            title={`Trong kỳ ${period.from} → ${period.to}`}
          >
            Góp quỹ <span className="tfv2-tab-count tfv2-tab-count--contrib">{contributionsInPeriodView.length}{contributionsInPeriodView.length !== contributions.length ? `/${contributions.length}` : ''}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={flowTab === 'withdraw'}
            data-selected={flowTab === 'withdraw' ? 'true' : 'false'}
            className={'tfv2-tab' + (flowTab === 'withdraw' ? ' active' : '')}
            onClick={() => setFlowTab('withdraw')}
            title={`Trong kỳ ${period.from} → ${period.to}`}
          >
            Rút tiền <span className="tfv2-tab-count tfv2-tab-count--withdraw">{withdrawalsInPeriodView.length}{withdrawalsInPeriodView.length !== withdrawals.length ? `/${withdrawals.length}` : ''}</span>
          </button>
          {/* §K6-β3-b-2 · D226 · TAB ẨN (hidden tab, không empty tab) khi caller
              không có permKey `expense`. Regex guard neo cả `expenseVisible &&`
              lẫn `setFlowTab('expense')` trên cùng block. */}
          {expenseVisible && (
            <button
              type="button"
              role="tab"
              aria-selected={flowTab === 'expense'}
              data-selected={flowTab === 'expense' ? 'true' : 'false'}
              className={'tfv2-tab' + (flowTab === 'expense' ? ' active' : '')}
              onClick={() => setFlowTab('expense')}
              title={`D117 · chi phí thường + ứng cá nhân. Rút quỹ không hiện ở đây. Trong kỳ ${period.from} → ${period.to}`}
            >
              Chi phí <span className="tfv2-tab-count tfv2-tab-count--expense">{expensesInPeriodView.length}{expensesInPeriodView.length !== expenses.length ? `/${expenses.length}` : ''}</span>
            </button>
          )}
          {/* spec:332 shows a single "+ Thêm dòng" pill in the tab bar controlling
              whichever tab is active. Each ledger (Contribution/Withdrawal/Expense)
              owns its OWN "+ Thêm" affordance + `adding` row-state internally
              (encapsulation — no cross-component imperative trigger, no ref hack).
              Kept as-is: the equivalent primary "+ Thêm" button renders inside
              each ledger's own head row (.tfv2-ledger-head, same tfv2-btn-primary
              visual family) — functionally identical affordance, one field over. */}
        </div>

        {flowTab === 'contrib' && (
          <ContributionLedger
            rows={contributionsInPeriodView}
            founders={founders}
            canAdd={canWrite}
            canDelete={canWrite}
            onChange={setContributions}
          />
        )}
        {flowTab === 'withdraw' && (
          <WithdrawalLedger
            rows={withdrawalsInPeriodView}
            founders={founders}
            canAdd={canWrite}
            canDelete={canWrite}
            onChange={setWithdrawals}
          />
        )}
        {flowTab === 'expense' && (
          <>
            <div className="tfv2-help-box" title="D117d · MASTER giả định, có thể lật">
              <MSIcon name="help" size={15} />
              <span>Hoàn ứng cho ai đã ứng tiền cá nhân? Ghi một dòng ở tab <b>Rút tiền</b>
              (chọn đúng người). <i>Còn giữ</i> của người đó tự về 0; <i>Quỹ Giữ</i> không đổi.</span>
            </div>
            <ExpenseLedger
              rows={expensesInPeriodView}
              categories={expenseCategories}
              founders={founders}
              canAdd={canWrite}
              canDelete={canWrite}
              onChange={setExpenses}
            />
          </>
        )}
      </TierAccordion>

      {/* Tầng 3 · Nạp ngân sách — kỳ (D126) */}
      <TierAccordion tier={TIER_DEFS[3]} collapsed={collapsed[TIER_DEFS[3].id]} onToggle={toggle} icon="upload" iconVariant={3}>
        <TopupSummaryTable
          rows={topupsInPeriodView}
          canWrite={canWrite}
          onEdit={(r) => setEditingTopup(r)}
          onDelete={(r) => setDeletingTopup(r)}
        />
        <div className="tfv2-t3-actions">
          <span className="tfv2-t3-summary-line">
            {topupsInPeriodView.length}{topupsInPeriodView.length !== topups.length ? `/${topups.length}` : ''} đợt nạp trong kỳ
          </span>
          {/* K9a · V5 · Lối vào từ đúng NƠI TIỀN RỜI QUỸ (§K9a V3 · D99 vế 3).
              CẤM thêm mục nav (IA v2 khoá). CẤM gõ đường dẫn vào nhãn — dùng
              <Link href> chứ không phải chuỗi trong câu văn (§0.1e vế 3). */}
          <a href="/treasury/reconciliation" className="tfv2-link-pill" title="Đối soát ký quỹ · phương trình đóng 8 số hạng (D32 · §K.2)">
            <MSIcon name="balance" size={15} />
            Đối soát ký quỹ
          </a>
          {canWrite && (
            <button type="button" className="tfv2-btn-primary" onClick={() => setShowTopupForm(true)}>
              + Đợt nạp
            </button>
          )}
        </div>
      </TierAccordion>

      {/* Tầng 4 · Tổng hợp tháng — rate + chênh lệch (rút gọn) */}
      <TierAccordion tier={TIER_DEFS[4]} collapsed={collapsed[TIER_DEFS[4].id]} onToggle={toggle} icon="table_chart" iconVariant={4}>
        <RateMatrixZone rateMatrix={rateMatrix} />
      </TierAccordion>

      <PageFooter refreshHref="/treasury/fund" lastSyncTime={lastSyncTime} />

      {showTopupForm && (
        <TopupFormModal
          mode="create"
          accountTypes={accountTypes}
          currencies={currencies}
          affiliateOffers={affiliateOffers}
          treasuryAccounts={treasuryAccounts}
          canCreateTreasuryAccount={canCreateTreasuryAccount}
          onCreated={onTopupCreated}
          onClose={() => setShowTopupForm(false)}
        />
      )}
      {/* K-TOPUP-CRUD-α+ δ (D354 vế i): edit-mode reuses the same modal shell with
          initialRow preload + PATCH-URL routing inside the component. */}
      {editingTopup && (
        <TopupFormModal
          mode="edit"
          initialRow={editingTopup}
          accountTypes={accountTypes}
          currencies={currencies}
          affiliateOffers={affiliateOffers}
          treasuryAccounts={treasuryAccounts}
          canCreateTreasuryAccount={canCreateTreasuryAccount}
          onCreated={onTopupUpdated}
          onClose={() => setEditingTopup(null)}
        />
      )}
      {/* K-TOPUP-CRUD-α+ δ (D092 CẤM window.confirm): in-page delete confirm. */}
      {deletingTopup && (
        <DeleteTopupConfirmModal
          row={deletingTopup}
          busy={topupBusy}
          error={topupError}
          onCancel={() => {
            if (topupBusy) return;
            setDeletingTopup(null);
            setTopupError(null);
          }}
          onConfirm={confirmDeleteTopup}
        />
      )}
    </div>
  );
}

// K-TOPUP-CRUD-α+ δ (D092 · D115): inline delete-confirm modal cho Topup rows.
// D092 cấm window.confirm cho money entry ⇒ modal in-page với 2 nút Huỷ/Xoá.
// Chữ hiển thị bằng ngôn ngữ nghiệp vụ, KHÔNG chèn D-code (UI_LAW X-11).
function DeleteTopupConfirmModal({
  row,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  row: Topup;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  // K-TOPUP-CRUD-α+ ε' (UI_LAW X-12): fmtDate handles null/undefined/invalid.
  const dateStr = fmtDate(row.date);
  const amountStr = `${Number(row.amount).toLocaleString('en-US')} ${row.currency}`;
  const monthKey = row.date ? String(row.date).slice(0, 7) : null;
  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/50"
      onClick={busy ? undefined : onCancel}
    >
      <div
        className="card p-5 w-full mx-4"
        style={{ maxWidth: 480, background: 'var(--surface-panel)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-semibold mb-3">Xoá đợt nạp?</h3>
        <p className="text-sm mb-2">
          Xoá đợt nạp ngày <b>{dateStr}</b>, <b>{amountStr}</b>?
        </p>
        <p className="text-xs muted mb-3">
          Rate giá vốn tháng {monthKey ?? 'đó'} sẽ tính lại theo dữ liệu mới. Bản in cũ của tháng đó có thể lệch số VNĐ.
        </p>
        {error && (
          <div className="text-xs mb-3" style={{ color: 'var(--status-bad-fg)' }}>{error}</div>
        )}
        <div className="flex justify-end gap-2">
          <button className="lp-btn" onClick={onCancel} disabled={busy}>Huỷ</button>
          <button
            className="lp-btn"
            style={{ background: 'var(--status-bad-bg)', color: 'var(--status-bad-fg)', borderColor: 'var(--status-bad-border)' }}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Đang xoá…' : 'Xoá'}
          </button>
        </div>
      </div>
    </div>
  );
}

// K-TREASURY-FUND-V2-α (D383): chọn tông chip "Loại TK" theo giá trị D260
// open-list (TKCN/MCC/Invoice hôm nay, KHÔNG suy trách nhiệm thanh toán — chỉ
// trình bày màu). "generic" fallback dùng cho giá trị tương lai chưa map.
function topupKindTone(accountType: string): 'agency' | 'invoice' | 'generic' {
  const v = (accountType || '').toLowerCase();
  if (v.includes('invoice')) return 'invoice';
  if (v.includes('mcc') || v.includes('tkcn') || v.includes('agency')) return 'agency';
  return 'generic';
}
function topupKindIcon(tone: 'agency' | 'invoice' | 'generic'): MSIconName {
  return tone === 'invoice' ? 'receipt' : 'business_center';
}
// Trạng thái pill tone — spec:389/407 "Đã khớp" (matched) / "Chờ đối soát" (pending).
function topupStatusTone(status: string): 'matched' | 'pending' | null {
  const v = (status || '').toLowerCase();
  if (v.includes('khớp') || v.includes('matched') || v.includes('done')) return 'matched';
  if (v.includes('chờ') || v.includes('pending')) return 'pending';
  return null;
}

// Tầng 3 · Nạp ngân sách · bảng 6 cột cốt lõi (V1 Tier 3).
// Cột phụ (Phí · Status · Pay · Note) vào hàng mở rộng (bấm +) — GIỮ NGUYÊN
// tập cột (L-01 cấm đổi hình dạng dữ liệu/cột bảng); chỉ đổi màu/chip trình bày.
function TopupSummaryTable({
  rows,
  canWrite = false,
  onEdit,
  onDelete,
}: {
  rows: Topup[];
  canWrite?: boolean;
  onEdit?: (row: Topup) => void;
  onDelete?: (row: Topup) => void;
}) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const total = useMemo(() => {
    let s = 0;
    for (const r of rows) {
      const src = r.amountSource == null ? null : Number(r.amountSource);
      const rate = r.rateVndPerUnit == null ? null : Number(r.rateVndPerUnit);
      if (src != null && rate != null && Number.isFinite(src) && Number.isFinite(rate)) s += src * rate;
    }
    return s;
  }, [rows]);
  // K-TOPUP-CRUD-α+ δ (D354 vế i): +1 column for Sửa/Xoá affordances when canWrite.
  const cols = canWrite ? 8 : 7;
  return (
    <div>
      <div className="tfv2-t3-summary-line">
        <span>Σ TT VNĐ (suy ra) <b className="tfv2-sum-strong tfv2-value-accent">{fmtVnd(total)}</b></span>
        <span className="tfv2-sum-dot">·</span>
        <span><b>{rows.length}</b> đợt nạp trong kỳ</span>
      </div>
      <div className="tfv2-table-wrap">
        <table className="tfv2-table">
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th style={{ width: 110 }}>Ngày</th>
              <th style={{ width: 130 }}>Loại TK</th>
              <th className="tfv2-num" style={{ width: 130 }}>Quỹ Ads</th>
              <th className="tfv2-num" style={{ width: 130 }}>Tiền Chuyển</th>
              <th className="tfv2-num" style={{ width: 140 }}>Rate ₫/đơn vị</th>
              <th className="tfv2-num">TT VNĐ (suy ra)</th>
              {canWrite && <th style={{ width: 120 }}></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={cols} className="th-ledger-empty">Chưa có đợt nạp nào.</td></tr>
            )}
            {rows.map((r) => {
              const src = r.amountSource == null ? null : Number(r.amountSource);
              const rate = r.rateVndPerUnit == null ? null : Number(r.rateVndPerUnit);
              const ttVnd = src != null && rate != null ? src * rate : null;
              const fee = src != null ? src - Number(r.amount) : null;
              const isExpanded = expandedId === r.id;
              const kindTone = topupKindTone(r.accountType);
              const statusTone = topupStatusTone(r.status || '');
              return (
                <>
                  <tr key={r.id}>
                    <td>
                      <button type="button" className="th-btn-mini" onClick={() => setExpandedId(isExpanded ? null : r.id)} aria-label="Xem cột phụ">
                        {isExpanded ? '−' : '+'}
                      </button>
                    </td>
                    <td className="tfv2-mono">{fmtDate(r.date)}</td>
                    <td>
                      {r.accountType ? (
                        <span className={'tfv2-chip-kind tfv2-chip-kind--' + kindTone}>
                          <MSIcon name={topupKindIcon(kindTone)} size={13} />
                          {r.accountType}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="tfv2-num tfv2-mono">{Number(r.amount).toLocaleString('en-US')} {r.currency}</td>
                    <td className="tfv2-num tfv2-mono">{src == null ? '—' : `${src.toLocaleString('en-US')} ${r.currency}`}</td>
                    <td className="tfv2-num tfv2-mono">{rate == null ? '—' : rate.toLocaleString('en-US')}</td>
                    <td className="tfv2-num tfv2-value-accent" style={{ fontWeight: 650 }}>{ttVnd == null ? '—' : fmtVnd(ttVnd)}</td>
                    {canWrite && (
                      <td style={{ whiteSpace: 'nowrap', paddingLeft: 12 }}>
                        <div className="th-ledger-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="th-btn-mini"
                            onClick={() => onEdit?.(r)}
                            aria-label="Sửa đợt nạp"
                            title="Sửa"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="th-btn-mini"
                            onClick={() => onDelete?.(r)}
                            aria-label="Xoá đợt nạp"
                            title="Xoá"
                          >
                            Xoá
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                  {isExpanded && (
                    <tr key={`${r.id}-ext`} className="th-ledger-extend-row">
                      <td colSpan={cols}>
                        <div className="th-ledger-extend-grid">
                          <div><span className="th-ledger-extend-label">CID:</span> {r.cid || '—'}</div>
                          <div><span className="th-ledger-extend-label">Đơn vị:</span> {r.currency}</div>
                          <div><span className="th-ledger-extend-label">Nạp vào:</span> {r.destinationAccount ? `${r.destinationAccount.name} (${r.destinationAccount.kind})` : '—'}</div>
                          <div><span className="th-ledger-extend-label">Phí (suy ra):</span> {fee == null ? '—' : `${fee.toLocaleString('en-US')} ${r.currency}`}</div>
                          <div>
                            <span className="th-ledger-extend-label">Trạng thái:</span>{' '}
                            {statusTone ? (
                              <span className={'tfv2-status-pill tfv2-status-pill--' + statusTone}>
                                <span className={'tfv2-status-dot tfv2-status-dot--' + statusTone} />
                                {r.status}
                              </span>
                            ) : (r.status || '—')}
                          </div>
                          <div><span className="th-ledger-extend-label">Pay:</span> {r.paidBy || '—'}</div>
                          <div style={{ gridColumn: '1 / -1' }}><span className="th-ledger-extend-label">Ghi chú:</span> {r.note || '—'}</div>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
