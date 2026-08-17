'use client';

// K4b · FUND UI/UX (D115 · D116) — 4 tầng dọc, gập/mở nhớ trạng thái, nhập kiểu sổ.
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

import { useMemo, useState } from 'react';
import './fund-workspace.css';
import ExplainButton from '@/components/ExplainButton';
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
import DateRangePicker from '@/app/(dash)/expenses/_client/DateRangePicker';

// K3a-v2 · 5 vế đợt nạp — giữ hình dạng cũ cho Tầng 3
type Topup = {
  id: number;
  date: string;
  affiliateOfferId: number;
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

type Summary = {
  totalContributionsUsd: number;
  totalExpensesUsd: number;
  totalTopupsUsd: number;
  totalCommissionsUsd: number;
  netBalanceUsd: number;
  byMonth: Array<{ month: string; contributionsUsd: number; expensesUsd: number; topupsUsd: number }>;
  currencyBreakdown: Record<string, { contributions: number; expenses: number; topups: number }>;
  topupsNonUsdByCurrency?: Record<string, number>;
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
type PnlPayload = {
  commissionsVnd: number;
  adsCostVnd: number;
  otherExpenseVnd: number;
  netVnd: number;
  hasAdsData: boolean;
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
  canWrite: boolean;           // LEADER+ · TREASURY_WRITE (D92)
  currentUserId: number;       // K4b · D115c · localStorage key
  currentWorkspaceId: number | null; // K4b · D115c · localStorage key
  // K5b · V4 · V5 · props MỚI
  period: { from: string; to: string };
  contributionsInPeriod: ContributionRow[];   // D126b · subset TRONG KỲ
  pnl: PnlPayload;
};

const fmtVnd = (v: number | null | undefined) =>
  v == null ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');
const fmtUsd = (v: number | null | undefined) =>
  v == null ? '' : '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });

// K4b · Tầng khai DẠNG DỮ LIỆU (guard b1 · D115c)
const TIER_DEFS: TierDef[] = [
  { id: 'tier-0-kpi',       label: 'KPI · Dải chỉ số',        pinned: true },
  { id: 'tier-1-holdings',  label: 'Quỹ & Người (D69 · D116)', defaultCollapsed: false },
  { id: 'tier-2-flow',      label: 'Dòng tiền quỹ · Góp | Rút', defaultCollapsed: false },
  { id: 'tier-3-topup',     label: 'Nạp ngân sách (K3a-v2)',   defaultCollapsed: true },
  { id: 'tier-4-summary',   label: 'Tổng hợp tháng · Rate + Δ (K9a đầy đủ)', defaultCollapsed: true },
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
  canWrite,
  currentUserId,
  currentWorkspaceId,
  period,
  contributionsInPeriod,
  pnl,
}: Props) {
  const [contributions, setContributions] = useState(initialContributions);
  const [topups, setTopups] = useState(initialTopups);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>(initialWithdrawals);
  const [expenses, setExpenses] = useState<ExpenseRow[]>(initialExpenses);
  const [summary] = useState(initialSummary);
  const [rateMatrix] = useState(initialRateMatrix);
  const [profitSplits, setProfitSplits] = useState<ProfitSplitRow[]>(initialProfitSplits);

  const [flowTab, setFlowTab] = useState<'contrib' | 'withdraw' | 'expense'>('contrib');
  const [showTopupForm, setShowTopupForm] = useState(false);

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
  }

  return (
    <div className="th-workspace">
      <div className="th-header">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="th-title">Treasury · <span className="th-title-accent">Tổng Quỹ</span></h1>
            <ExplainButton topic="billing-canon" />
          </div>
          <div className="th-breadcrumb">Dashboard › Treasury › Fund · 4 tầng dọc · nhập kiểu sổ</div>
        </div>
        <TierToolbar onExpandAll={expandAll} onCollapseAll={collapseAll} />
      </div>

      {/* K5b · V5 · D126c · NHÃN theo NHÓM (không tag từng số). Tầng 0 KPI có
          BỐN ô luỹ kế + MỘT ô theo kỳ (Lãi/Lỗ kỳ). Nhãn dải giải thích ranh giới
          ở phía trên; ô Lãi/Lỗ kỳ có badge nhỏ vì đứng lẫn giữa các ô luỹ kế
          (D126c câu cuối · dấu riêng lẻ ở chỗ "mơ hồ thật"). */}
      <TierAccordion tier={TIER_DEFS[0]} collapsed={false} onToggle={toggle}>
        <div className="text-xs text-secondary mb-2" style={{ fontStyle: 'italic' }}>
          Bốn ô đầu: <b>từ đầu tới nay</b> (không cắt kỳ · D126 · D69). Ô cuối: <b>Lãi/Lỗ trong kỳ đã chọn</b>.
        </div>
        <div className="th-kpi-row">
          <div className="th-stat">
            <div className="th-stat-label">Số dư ròng</div>
            <div className="th-stat-val">{fmtUsd(summary.netBalanceUsd)}</div>
          </div>
          <div className="th-stat">
            <div className="th-stat-label">Đã góp</div>
            <div className="th-stat-val">{fmtUsd(summary.totalContributionsUsd)}</div>
          </div>
          <div className="th-stat">
            <div className="th-stat-label">Đã rút</div>
            <div className="th-stat-val">{fmtVnd(totalWithdrawnVnd)}</div>
          </div>
          <div className="th-stat">
            <div className="th-stat-label">Còn giữ (của tôi)</div>
            <div className="th-stat-val">{conGiuOfMe == null ? '—' : fmtVnd(conGiuOfMe)}</div>
          </div>
          {/* K5b · V4 · D125 · Lãi/Lỗ kỳ = Commission − Ads Cost − Chi phí khác.
              Bonus × 0 (D31b): paymentsTotalUsd là settled ⇒ không chứa Bonus. */}
          <div className="th-stat" title={`Kỳ ${period.from} → ${period.to} · CHỈ ô này theo kỳ`}>
            <div className="th-stat-label">
              Lãi/Lỗ kỳ <span style={{ fontSize: 10, padding: '0 4px', borderRadius: 3, background: 'var(--m11-panel-alt)' }}>trong kỳ</span>
            </div>
            <div className="th-stat-val" style={{ color: pnl.netVnd < 0 ? 'var(--data-neg)' : (pnl.netVnd > 0 ? 'var(--badge-good-bg)' : undefined) }}>
              {pnl.hasAdsData || pnl.commissionsVnd !== 0 || pnl.otherExpenseVnd !== 0
                ? fmtVnd(pnl.netVnd)
                : <span className="muted" style={{ fontStyle: 'italic', fontSize: 12 }} title="Chưa có tỷ giá + chưa có Commission/Chi phí trong kỳ (D127b)">chưa đủ dữ liệu</span>}
            </div>
          </div>
        </div>
        {/* K5b · V4 · Chi tiết ba vế (hover-only badge inline · mặt DƯƠNG E17). */}
        <div className="text-xs text-secondary mt-2" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <span>Commission: <b>{fmtVnd(pnl.commissionsVnd)}</b></span>
          <span>− Ads Cost: <b>{pnl.hasAdsData ? fmtVnd(pnl.adsCostVnd) : <span className="muted italic">chưa có tỷ giá</span>}</b></span>
          <span>− Chi phí khác: <b>{fmtVnd(pnl.otherExpenseVnd)}</b></span>
          {pnl.warnings.commissionsUnsoldCount > 0 && <span style={{ color: 'var(--data-neg)' }}>· {pnl.warnings.commissionsUnsoldCount} commission chưa bán</span>}
          {pnl.warnings.expenseNonVndCount > 0 && <span style={{ color: 'var(--data-neg)' }}>· {pnl.warnings.expenseNonVndCount} chi phí ngoài VNĐ</span>}
          {pnl.warnings.expenseExcludedCount > 0 && <span title="D30b · cờ excludeFromFund — chỉ đầu tư tài sản">· {pnl.warnings.expenseExcludedCount} chi loại khỏi quỹ</span>}
          {pnl.warnings.adsUnclassifiedCidCount > 0 && <span style={{ color: 'var(--data-neg)' }}>· {pnl.warnings.adsUnclassifiedCidCount} CID chưa gán Loại TK</span>}
          {pnl.warnings.adsMissingRateRowCount > 0 && <span style={{ color: 'var(--data-neg)' }}>· {pnl.warnings.adsMissingRateRowCount} tháng thiếu tỷ giá</span>}
        </div>
      </TierAccordion>

      {/* K5b · V5 · D125f · D126c · BỘ CHỌN KỲ đặt NGAY TRONG VÙNG NÓ ĐIỀU KHIỂN
          (giữa vùng luỹ kế Tầng 1 và vùng "chảy" Tầng 2/3/4). Vị trí tự nói phạm
          vi — không tag từng số. DÙNG LẠI DateRangePicker của /expenses (RULE-3). */}
      <section className="rounded-xl border border-decorative bg-surface-panel p-3">
        <div className="text-xs text-secondary mb-2" style={{ fontStyle: 'italic' }}>
          <b>Kỳ đang xem:</b> {period.from} → {period.to} · áp cho Tầng 2 (dòng chảy),
          Tầng 3 (đợt nạp), Tầng 4 (tháng), <b>và</b> ô "Lãi/Lỗ kỳ" ở Tầng 0. Số
          luỹ kế phía trên KHÔNG cắt (D126).
        </div>
        <DateRangePicker initialFrom={period.from} initialTo={period.to} />
      </section>

      {/* Tầng 1 · Quỹ & Người */}
      <TierAccordion tier={TIER_DEFS[1]} collapsed={collapsed[TIER_DEFS[1].id]} onToggle={toggle}>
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

        {/* ProfitSplit đứng cạnh HoldingsPanel — cùng tầng "Quỹ & Người" */}
        <div className="th-tier-subblock">
          <div className="th-tier-subblock-title">Chia lãi tháng × người (D38 · D72)</div>
          <ProfitSplitPanel
            initialRows={profitSplits}
            founders={founders}
            canManage={canManageContrib}
            onRowsChange={setProfitSplits}
          />
        </div>
      </TierAccordion>

      {/* Tầng 2 · Dòng tiền quỹ · 3 tab (K4c · D117 thêm Chi phí) */}
      <TierAccordion tier={TIER_DEFS[2]} collapsed={collapsed[TIER_DEFS[2].id]} onToggle={toggle}>
        <div className="th-tabs" role="tablist" aria-label="Dòng tiền quỹ">
          <button
            type="button"
            role="tab"
            aria-selected={flowTab === 'contrib'}
            className={`th-tab ${flowTab === 'contrib' ? 'active' : ''}`}
            onClick={() => setFlowTab('contrib')}
            title={`Trong kỳ ${period.from} → ${period.to} (D126)`}
          >
            Góp quỹ ({contributionsInPeriodView.length}{contributionsInPeriodView.length !== contributions.length ? `/${contributions.length}` : ''})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={flowTab === 'withdraw'}
            className={`th-tab ${flowTab === 'withdraw' ? 'active' : ''}`}
            onClick={() => setFlowTab('withdraw')}
            title={`Trong kỳ ${period.from} → ${period.to} (D126)`}
          >
            Rút tiền ({withdrawalsInPeriodView.length}{withdrawalsInPeriodView.length !== withdrawals.length ? `/${withdrawals.length}` : ''})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={flowTab === 'expense'}
            className={`th-tab ${flowTab === 'expense' ? 'active' : ''}`}
            onClick={() => setFlowTab('expense')}
            title={`D117 · chi phí thường + ứng cá nhân. Rút quỹ không hiện ở đây. Trong kỳ ${period.from} → ${period.to}`}
          >
            Chi phí ({expensesInPeriodView.length}{expensesInPeriodView.length !== expenses.length ? `/${expenses.length}` : ''})
          </button>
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
            <div className="th-ledger-help" title="D117d · MASTER giả định, có thể lật">
              <b>?</b> Hoàn ứng cho ai đã ứng tiền cá nhân? ⇒ Ghi một dòng ở tab <b>Rút tiền</b>
              (chọn đúng người). <i>Còn giữ</i> của người đó tự về 0; <i>Quỹ Giữ</i> không đổi.
              Không dựng khái niệm "hoàn ứng" riêng.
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
      <TierAccordion tier={TIER_DEFS[3]} collapsed={collapsed[TIER_DEFS[3].id]} onToggle={toggle}>
        <TopupSummaryTable rows={topupsInPeriodView} />
        {canWrite && (
          <div className="th-ledger-head" style={{ marginTop: 12 }}>
            <div className="th-ledger-summary">
              <span className="th-ledger-summary-count">
                {topupsInPeriodView.length}{topupsInPeriodView.length !== topups.length ? `/${topups.length}` : ''} đợt nạp trong kỳ · form modal (Topup 8 fields — giữ modal)
              </span>
            </div>
            <button type="button" className="th-btn-mini th-btn-primary" onClick={() => setShowTopupForm(true)}>
              + Đợt nạp
            </button>
          </div>
        )}
      </TierAccordion>

      {/* Tầng 4 · Tổng hợp tháng — rate + chênh lệch (rút gọn) */}
      <TierAccordion tier={TIER_DEFS[4]} collapsed={collapsed[TIER_DEFS[4].id]} onToggle={toggle}>
        <RateMatrixZone rateMatrix={rateMatrix} />
      </TierAccordion>

      {showTopupForm && (
        <TopupFormModal
          accountTypes={accountTypes}
          currencies={currencies}
          affiliateOffers={affiliateOffers}
          onCreated={onTopupCreated}
          onClose={() => setShowTopupForm(false)}
        />
      )}
    </div>
  );
}

// Tầng 3 · Nạp ngân sách · bảng 6 cột cốt lõi (V1 Tier 3).
// Cột phụ (Phí · Status · Pay · Note) vào hàng mở rộng (bấm +).
function TopupSummaryTable({ rows }: { rows: Topup[] }) {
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
  return (
    <div className="th-ledger">
      <div className="th-ledger-head">
        <div className="th-ledger-summary">
          <span className="th-ledger-summary-label">TT VNĐ (Σ suy ra)</span>
          <span className="th-ledger-summary-val">{fmtVnd(total)}</span>
          <span className="th-ledger-summary-count">{rows.length} đợt nạp</span>
        </div>
      </div>
      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th style={{ width: 110 }}>Ngày</th>
              <th style={{ width: 100 }}>Loại TK</th>
              <th style={{ width: 130, textAlign: 'right' }}>Quỹ Ads</th>
              <th style={{ width: 130, textAlign: 'right' }}>Tiền Chuyển</th>
              <th style={{ width: 140, textAlign: 'right' }}>Rate ₫/đơn vị</th>
              <th style={{ textAlign: 'right' }}>TT VNĐ (suy ra)</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="th-ledger-empty">Chưa có đợt nạp nào.</td></tr>
            )}
            {rows.map((r) => {
              const src = r.amountSource == null ? null : Number(r.amountSource);
              const rate = r.rateVndPerUnit == null ? null : Number(r.rateVndPerUnit);
              const ttVnd = src != null && rate != null ? src * rate : null;
              const fee = src != null ? src - Number(r.amount) : null;
              const isExpanded = expandedId === r.id;
              return (
                <>
                  <tr key={r.id}>
                    <td>
                      <button type="button" className="th-btn-mini" onClick={() => setExpandedId(isExpanded ? null : r.id)} aria-label="Xem cột phụ">
                        {isExpanded ? '−' : '+'}
                      </button>
                    </td>
                    <td>{r.date ? String(r.date).slice(0, 10) : ''}</td>
                    <td>{r.accountType || '—'}</td>
                    <td style={{ textAlign: 'right' }}>{Number(r.amount).toLocaleString('en-US')} {r.currency}</td>
                    <td style={{ textAlign: 'right' }}>{src == null ? '—' : `${src.toLocaleString('en-US')} ${r.currency}`}</td>
                    <td style={{ textAlign: 'right' }}>{rate == null ? '—' : rate.toLocaleString('en-US')}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{ttVnd == null ? '—' : fmtVnd(ttVnd)}</td>
                  </tr>
                  {isExpanded && (
                    <tr key={`${r.id}-ext`} className="th-ledger-extend-row">
                      <td colSpan={7}>
                        <div className="th-ledger-extend-grid">
                          <div><span className="th-ledger-extend-label">CID:</span> {r.cid || '—'}</div>
                          <div><span className="th-ledger-extend-label">Đơn vị:</span> {r.currency}</div>
                          <div><span className="th-ledger-extend-label">Phí (suy ra):</span> {fee == null ? '—' : `${fee.toLocaleString('en-US')} ${r.currency}`}</div>
                          <div><span className="th-ledger-extend-label">Trạng thái:</span> {r.status || '—'}</div>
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
