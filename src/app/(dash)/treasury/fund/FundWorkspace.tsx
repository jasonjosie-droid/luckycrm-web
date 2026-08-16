'use client';

import { useMemo, useState, ReactNode } from 'react';
import './fund-workspace.css';
import ExplainButton from '@/components/ExplainButton';
import SortableTh from '@/components/table/SortableTh';
import EditableCell from '@/components/table/EditableCell';
// K3a-v2-FIX-2: 3 form modal + rate matrix zone (V-F2-1 · V-F2-5 · V-F2-2)
import TopupFormModal from './_components/TopupFormModal';
import ContribFormModal, { type FounderOption } from './_components/ContribFormModal';
import RateMatrixZone from './_components/RateMatrixZone';
// K4 · FUND v2 (D69 · D38 · D72 · D114)
import HoldingsPanel from './_components/HoldingsPanel';
import ProfitSplitPanel, { type ProfitSplitRow } from './_components/ProfitSplitPanel';

// -------------- Types --------------

// K4 · FUND v2 (D114): contributor text → contributorUserId (soft FK).
type Contribution = {
  id: number;
  date: string;
  amount: string;      // Decimal serialized as string
  currency: string;
  contributorUserId: number | null;
  rateUsd: string | null;
  note: string | null;
  workspaceId: number | null;
  createdAt: string;
};

// K3a-v2 · 5 vế đợt nạp (SHEET §1). Phí + TT VNĐ suy ra client-side, không lưu.
type Topup = {
  id: number;
  date: string;
  affiliateOfferId: number;
  cid: string | null;
  accountType: string;               // 'Invoice' | 'Ngưỡng' (DB CHECK)
  amount: string;                    // lượng ĐÍCH (Quỹ Ads) in `currency`
  amountSource: string | null;       // lượng NGUỒN (Tiền Chuyển) in `currency`
  currency: string;                  // display code
  currencyId: number | null;         // FK Currency SoT (D89)
  rateVndPerUnit: string | null;     // ₫ per 1 đơn vị (nhập tay từng đợt) — GIÁ MUA
  status: string;
  paidBy: string | null;
  note: string | null;
};

type Withdrawal = {
  id: number;
  date: string;
  amount: string;
  currency: string;
  description: string;
  paidBy: string;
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

// K3a-v2 · V4 · RateMatrixRow (mirror of @/lib/treasury type — client can't import server module).
// V-FIX-1: accountType là DANH SÁCH MỞ từ Taxonomy (D90) — union type sai, dùng string.
// V-F2-2: sourceMonth để phân biệt rate của chính tháng vs fallback từ tháng trước.
type RateMatrixRow = {
  monthKey: string;
  accountType: string;
  currencyCode: string;
  rate: number | null;
  sourceMonth: string | null;
};

// K3a-v2-FIX-2 · V-F2-1 dropdown options (page.tsx fetch từ Currency + Taxonomy runtime).
type CurrencyOpt = { id: number; code: string; name: string; decimals: number };
type OfferOpt = { id: number; offerName: string };

type Props = {
  initialContributions: Contribution[];
  initialTopups: Topup[];
  initialWithdrawals: Withdrawal[];
  initialSummary: Summary;
  initialRateMatrix: RateMatrixRow[];
  // K4 · FUND v2 · props mới
  initialProfitSplits: ProfitSplitRow[];
  founders: FounderOption[];
  canManageContrib: boolean;   // FOUNDER+ — gác ProfitSplit + đủ điều kiện thêm khoản góp
  //
  currencies: CurrencyOpt[];
  accountTypes: string[];
  affiliateOffers: OfferOpt[];
  // K3a-v2-HOTFIX-2 · V-H2-1 (D94): boolean tính ở MÁY CHỦ qua `TREASURY_WRITE`
  // (page.tsx dùng chung với 2 route treasury). Đọc 1 nguồn — K6 đổi Permission chỉ
  // sửa `rbac-gate.ts`. Xoá `sessionRole` để cấm bản chép mảng vai lệch lịch (P8).
  canWrite: boolean;
};

// -------------- Formatters --------------

const fmtVnd = (v: number | null | undefined) =>
  v == null ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');
const fmtUsd = (v: number | null | undefined) =>
  v == null ? '' : '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
const fmtRate = (v: number | null | undefined) =>
  v == null || v === 0 ? '' : Number(v).toLocaleString('en-US');

function NumCell({ value, fmt }: { value: number | string | null | undefined; fmt: (v: number | null) => string }) {
  if (value == null || value === '') return <span className="th-num zero">—</span>;
  const n = Number(value);
  if (!Number.isFinite(n)) return <span className="th-num zero">—</span>;
  if (n === 0) return <span className="th-num zero">0</span>;
  const cls = n < 0 ? 'neg' : 'pos';
  return <span className={`th-num ${cls}`}>{fmt(n)}</span>;
}

function PillCell({ value }: { value: string | null | undefined }) {
  if (!value) return null;
  const v = String(value).toLowerCase();
  const cls = v.includes('deposit') || v.includes('done') || v.includes('paid')
    ? 'ok'
    : v.includes('pending') || v.includes('wait')
    ? 'warn'
    : v.includes('fail') || v.includes('reject')
    ? 'fail'
    : 'ok';
  return <span className={`th-pill ${cls}`}>{value}</span>;
}

function BadgeCell({ value }: { value: string | null | undefined }) {
  return value ? <span className="th-badge">{value}</span> : null;
}

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

function UserCell({ value }: { value: string | null | undefined }) {
  if (!value) return null;
  const name = String(value);
  return <span className="th-user-tag" data-init={initials(name)}>{name}</span>;
}

// -------------- Table helpers --------------

type ColSpec<Row> = {
  label: string;
  sortId?: string;
  width: number;
  align?: 'left' | 'right';
  pinned?: boolean;
  render: (r: Row, idx: number) => ReactNode;
  getValue?: (r: Row) => string | number | null | undefined;
};

function useSort() {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  function toggleSort(key: string) {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(key); setSortDir('desc'); }
  }
  return { sortKey, sortDir, toggleSort };
}

function sortRows<Row>(rows: Row[], cols: ColSpec<Row>[], sortKey: string | null, sortDir: 'asc' | 'desc'): Row[] {
  if (!sortKey) return rows;
  const spec = cols.find((c) => c.sortId === sortKey);
  if (!spec?.getValue) return rows;
  const dir = sortDir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = spec.getValue!(a);
    const vb = spec.getValue!(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
    return String(va).localeCompare(String(vb)) * dir;
  });
}

function PlainTable<Row>({
  rows, cols, sortKey, sortDir, toggleSort, height, rowKey,
}: {
  rows: Row[];
  cols: ColSpec<Row>[];
  sortKey: string | null;
  sortDir: 'asc' | 'desc';
  toggleSort: (k: string) => void;
  height?: number | string;
  rowKey?: (r: Row, idx: number) => string | number;
}) {
  const keyOf = (r: Row, idx: number): string | number => {
    if (rowKey) return rowKey(r, idx);
    const id = (r as { id?: string | number }).id;
    return id != null ? id : idx;
  };
  return (
    <div className="th-plain-table-wrap" style={{ height, overflow: 'auto' }}>
      <table className="th-plain-table" style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'auto', width: 'max-content', minWidth: '100%' }}>
        <thead>
          <tr>
            {cols.map((c) => (
              c.sortId ? (
                <SortableTh
                  key={c.label}
                  label={c.label}
                  sortId={c.sortId}
                  activeKey={sortKey}
                  activeDir={sortDir}
                  onToggle={toggleSort}
                />
              ) : (
                <th key={c.label} style={{ minWidth: c.width, textAlign: c.align || 'left' }}>{c.label}</th>
              )
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={keyOf(r, idx)}>
              {cols.map((c) => (
                <td key={c.label} style={{ minWidth: c.width, textAlign: c.align || 'left' }}>
                  {c.render(r, idx)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// -------------- Component --------------

export default function FundWorkspace({
  initialContributions,
  initialTopups,
  initialWithdrawals,
  initialSummary,
  initialRateMatrix,
  initialProfitSplits,
  founders,
  canManageContrib,
  currencies,
  accountTypes,
  affiliateOffers,
  canWrite,
}: Props) {
  const [contributions, setContributions] = useState(initialContributions);
  const [topups, setTopups] = useState(initialTopups);
  const [withdrawals] = useState(initialWithdrawals);
  const [summary] = useState(initialSummary);
  const [rateMatrix] = useState(initialRateMatrix);
  // K4 · FUND v2 · state cho ProfitSplit + Quỹ Giữ (D69 · D38 · D72).
  // ProfitSplit thay đổi ⇒ HoldingsPanel tự tính lại qua sumHoldingsByUser.
  const [profitSplits, setProfitSplits] = useState<ProfitSplitRow[]>(initialProfitSplits);
  const [saving, setSaving] = useState(false);
  // K3a-v2-FIX-2 · state cho 2 form modal (V-F2-1 · V-F2-5)
  const [showTopupForm, setShowTopupForm] = useState(false);
  const [showContribForm, setShowContribForm] = useState(false);

  // K3a-v2-HOTFIX-2 · V-H2-1: `canWrite` đến từ PROP (page.tsx tính qua `TREASURY_WRITE`).
  // K11 (D95): thang 3 bậc — canWrite dùng TREASURY_WRITE (khai một chỗ) qua server,
  // không chép mảng tên vai. Hotfix K3a-hotfix2 (b692d43) đã gỡ mảng vai cũ. FOUNDER bị KHOÁ ẩn
  // hoàn toàn 4 nút + 2 nút bảng. Guard hẹp (nhóm k) chặn tái phát bằng chính bản chép cứng đó.

  const contribSort = useSort();
  const monthlySort = useSort();
  const topupSort = useSort();
  const soduSort = useSort();
  const rutSort = useSort();

  // ---- Zone 1: Contributions ----

  const contribCols = useMemo<ColSpec<Contribution>[]>(() => [
    { label: '#', width: 50, render: (_, idx) => idx + 1 },
    { label: 'Ngày Góp', sortId: 'date', width: 110, render: (r) => (r.date ? String(r.date).slice(0, 10) : ''), getValue: (r) => r.date },
    {
      label: 'Số Tiền', sortId: 'amount', width: 150, align: 'right',
      render: (r) => (
        <EditableCell
          value={r.amount}
          disabled={!canWrite}
          inputType="number"
          format={(v) => (v == null || v === '' ? '' : fmtVnd(Number(v)))}
          onCommit={(nv) => {
            setContributions((prev) => prev.map((x) => (x.id === r.id ? { ...x, amount: nv } : x)));
          }}
        />
      ),
      getValue: (r) => Number(r.amount),
    },
    { label: 'Tiền tệ', sortId: 'currency', width: 80, render: (r) => <BadgeCell value={r.currency} />, getValue: (r) => r.currency },
    // K4 · FUND v2 (D114): resolve tên qua props `founders` (server đã load Membership.role='FOUNDER').
    // Fallback "người dùng đã xoá (#id)" để giữ hiển thị khi User bị xoá (soft FK, không cascade).
    { label: 'Người Góp', sortId: 'contributorUserId', width: 140,
      render: (r) => {
        if (r.contributorUserId == null) return <span className="th-num zero">—</span>;
        const f = founders.find((x) => x.id === r.contributorUserId);
        return <UserCell value={f ? f.name : `người dùng đã xoá (#${r.contributorUserId})`} />;
      },
      getValue: (r) => r.contributorUserId },
    {
      label: 'Ghi chú', sortId: 'note', width: 140,
      render: (r) => (
        <EditableCell
          value={r.note}
          disabled={!canWrite}
          onCommit={(nv) => {
            setContributions((prev) => prev.map((x) => (x.id === r.id ? { ...x, note: nv } : x)));
          }}
        />
      ),
      getValue: (r) => r.note,
    },
  ], [canWrite, founders]);

  const contribSorted = useMemo(() => sortRows(contributions, contribCols, contribSort.sortKey, contribSort.sortDir), [contributions, contribCols, contribSort.sortKey, contribSort.sortDir]);

  // ---- Zone 2: Monthly recap ----

  type MonthlyRow = { month: string; contribUsd: number; expenseUsd: number; topupUsd: number; chenhUsd: number };
  const monthlyRows = useMemo<MonthlyRow[]>(() => {
    const rows = summary.byMonth.map((m) => ({
      month: m.month,
      contribUsd: m.contributionsUsd,
      expenseUsd: m.expensesUsd,
      topupUsd: m.topupsUsd,
      chenhUsd: m.contributionsUsd - (m.topupsUsd + m.expensesUsd),
    }));
    return rows.length > 0 ? rows : [{ month: '(chưa có data)', contribUsd: 0, expenseUsd: 0, topupUsd: 0, chenhUsd: 0 }];
  }, [summary]);

  const monthlyCols = useMemo<ColSpec<MonthlyRow>[]>(() => [
    { label: 'Tháng', sortId: 'month', width: 100, render: (r) => r.month, getValue: (r) => r.month },
    { label: 'Góp Quỹ (USD)', sortId: 'contribUsd', width: 130, align: 'right', render: (r) => <NumCell value={r.contribUsd} fmt={fmtUsd} />, getValue: (r) => r.contribUsd },
    { label: 'Nạp Camp (USD)', sortId: 'topupUsd', width: 140, align: 'right', render: (r) => <NumCell value={r.topupUsd} fmt={fmtUsd} />, getValue: (r) => r.topupUsd },
    { label: 'Chi khác (USD)', sortId: 'expenseUsd', width: 140, align: 'right', render: (r) => <NumCell value={r.expenseUsd} fmt={fmtUsd} />, getValue: (r) => r.expenseUsd },
    { label: 'Chênh Lệch (USD)', sortId: 'chenhUsd', width: 150, align: 'right', render: (r) => <NumCell value={r.chenhUsd} fmt={fmtUsd} />, getValue: (r) => r.chenhUsd },
  ], []);

  const monthlySorted = useMemo(() => sortRows(monthlyRows, monthlyCols, monthlySort.sortKey, monthlySort.sortDir), [monthlyRows, monthlyCols, monthlySort.sortKey, monthlySort.sortDir]);

  // ---- Zone 3: Topups ----

  // K3a-v2 · 5 vế đợt nạp (SHEET §1). Cột Phí + TT VNĐ suy ra client-side, không lưu.
  //   phí       = amountSource − amount          (in native currency)
  //   TT VNĐ    = rateVndPerUnit × amountSource  (fix bug A — nhân với NGUỒN, không phải ĐÍCH)
  // Rate = GIÁ MUA (hệ tỷ giá D30a) — khác Wise-frozen. Nhãn ở tooltip.
  const topupCols = useMemo<ColSpec<Topup>[]>(() => [
    { label: 'Ngày', sortId: 'date', width: 100, render: (r) => (r.date ? String(r.date).slice(0, 10) : ''), getValue: (r) => r.date },
    { label: 'CID', sortId: 'cid', width: 110, render: (r) => <BadgeCell value={r.cid} />, getValue: (r) => r.cid },
    { label: 'TK', sortId: 'accountType', width: 70, render: (r) => <BadgeCell value={r.accountType} />, getValue: (r) => r.accountType },
    { label: 'Đơn vị', sortId: 'currency', width: 70, render: (r) => <BadgeCell value={r.currency} />, getValue: (r) => r.currency },
    { label: 'Quỹ Ads', sortId: 'amount', width: 110, align: 'right', render: (r) => <NumCell value={r.amount} fmt={(v) => (v == null ? '' : Number(v).toLocaleString('en-US'))} />, getValue: (r) => Number(r.amount) },
    { label: 'Tiền Chuyển', sortId: 'amountSource', width: 120, align: 'right', render: (r) => <NumCell value={r.amountSource} fmt={(v) => (v == null ? '' : Number(v).toLocaleString('en-US'))} />, getValue: (r) => (r.amountSource == null ? null : Number(r.amountSource)) },
    { label: 'Phí (suy ra)', sortId: 'fee', width: 100, align: 'right', render: (r) => {
        const src = r.amountSource == null ? null : Number(r.amountSource);
        if (src == null) return <span className="th-num zero">—</span>;
        return <NumCell value={src - Number(r.amount)} fmt={(v) => (v == null ? '' : Number(v).toLocaleString('en-US'))} />;
      }, getValue: (r) => (r.amountSource == null ? null : Number(r.amountSource) - Number(r.amount)) },
    { label: 'Rate (₫/đơn vị · giá mua)', sortId: 'rateVndPerUnit', width: 170, align: 'right', render: (r) => <NumCell value={r.rateVndPerUnit} fmt={fmtRate} />, getValue: (r) => (r.rateVndPerUnit == null ? null : Number(r.rateVndPerUnit)) },
    { label: 'TT VNĐ (suy ra · giá mua)', sortId: 'ttVnd', width: 180, align: 'right', render: (r) => {
        const src = r.amountSource == null ? null : Number(r.amountSource);
        const rate = r.rateVndPerUnit == null ? null : Number(r.rateVndPerUnit);
        if (src == null || rate == null) return <span className="th-num zero">—</span>;
        return <NumCell value={rate * src} fmt={fmtVnd} />;
      }, getValue: (r) => {
        const src = r.amountSource == null ? null : Number(r.amountSource);
        const rate = r.rateVndPerUnit == null ? null : Number(r.rateVndPerUnit);
        return src != null && rate != null ? rate * src : null;
      } },
    { label: 'Status', sortId: 'status', width: 100, render: (r) => <PillCell value={r.status} />, getValue: (r) => r.status },
    { label: 'Pay', sortId: 'paidBy', width: 110, render: (r) => <UserCell value={r.paidBy} />, getValue: (r) => r.paidBy },
    {
      label: 'Note', sortId: 'note', width: 140,
      render: (r) => (
        <EditableCell
          value={r.note}
          disabled={!canWrite}
          onCommit={(nv) => {
            setTopups((prev) => prev.map((x) => (x.id === r.id ? { ...x, note: nv } : x)));
          }}
        />
      ),
      getValue: (r) => r.note,
    },
  ], [canWrite]);

  const topupSorted = useMemo(() => sortRows(topups, topupCols, topupSort.sortKey, topupSort.sortDir), [topups, topupCols, topupSort.sortKey, topupSort.sortDir]);

  // ---- Zone 4: Balance matrix ----

  type SoduRow = { indicator: string; value: number };
  const soduRows = useMemo<SoduRow[]>(() => [
    { indicator: 'Total Góp Quỹ (USD)', value: summary.totalContributionsUsd },
    { indicator: 'Total Nạp Camp (USD)', value: summary.totalTopupsUsd },
    { indicator: 'Total Chi Ops (USD)', value: summary.totalExpensesUsd },
    { indicator: 'Total Commission (USD)', value: summary.totalCommissionsUsd },
    { indicator: 'Số Dư Ròng (USD)', value: summary.netBalanceUsd },
  ], [summary]);

  const soduCols = useMemo<ColSpec<SoduRow>[]>(() => [
    { label: 'Chỉ số', width: 220, render: (r) => r.indicator },
    { label: 'Giá trị', width: 120, align: 'right', render: (r) => <NumCell value={r.value} fmt={fmtUsd} /> },
  ], []);

  // ---- Zone 5: Withdrawals ----

  type RutRow = { id: number; date: string; paidBy: string; amount: string | null; description: string };
  const rutRowsSafe = useMemo<RutRow[]>(
    () => (withdrawals.length > 0
      ? withdrawals.map((w) => ({ id: w.id, date: w.date, paidBy: w.paidBy, amount: w.amount, description: w.description }))
      : [{ id: -1, date: '', paidBy: '', amount: null, description: '(chưa có phát sinh)' }]),
    [withdrawals],
  );

  const rutCols = useMemo<ColSpec<RutRow>[]>(() => [
    { label: '#', width: 50, render: (_, idx) => idx + 1 },
    { label: 'Ngày', sortId: 'date', width: 100, render: (r) => (r.date ? String(r.date).slice(0, 10) : ''), getValue: (r) => r.date },
    { label: 'Người rút', sortId: 'paidBy', width: 120, render: (r) => <UserCell value={r.paidBy} />, getValue: (r) => r.paidBy },
    { label: 'Số tiền', sortId: 'amount', width: 130, align: 'right', render: (r) => <NumCell value={r.amount} fmt={fmtVnd} />, getValue: (r) => (r.amount == null ? null : Number(r.amount)) },
    { label: 'Lý do', sortId: 'description', width: 160, render: (r) => r.description, getValue: (r) => r.description },
  ], []);

  const rutSorted = useMemo(() => sortRows(rutRowsSafe, rutCols, rutSort.sortKey, rutSort.sortDir), [rutRowsSafe, rutCols, rutSort.sortKey, rutSort.sortDir]);

  // ---- Create handlers ----
  //
  // K3a-v2-FIX-2 · V-F2-5 (D92b): xoá 4 hộp browser-prompt liên tiếp — chuyển sang
  // ContribFormModal (cùng khuôn TopupFormModal). Cả 2 form dùng 1 ngôn ngữ thị giác.
  // K3a-v2-FIX-2 · V-F2-1: thêm topup modal — cổng dữ liệu cho ống rateOfMonth.
  // `saving` giữ để chống UX flicker; state form riêng ở modal — modal tự quản busy.
  function onContribCreated(row: unknown) {
    setContributions((prev) => [row as Contribution, ...prev]);
  }
  function onTopupCreated(row: unknown) {
    setTopups((prev) => [row as Topup, ...prev]);
  }
  void saving;   // giữ hook cho tương lai (edit inline note đang set)

  return (
    <div className="th-workspace">
      <div className="th-header">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="th-title">Treasury · <span className="th-title-accent">Tổng Quỹ</span></h1>
            <ExplainButton topic="billing-canon" />
          </div>
          <div className="th-breadcrumb">Dashboard › Treasury › Fund · Live data from Postgres</div>
        </div>
        <div className="th-header-stats">
          <div className="th-stat">
            <div className="th-stat-label">Số dư ròng</div>
            <div className="th-stat-val">{fmtUsd(summary.netBalanceUsd)}</div>
          </div>
          <div className="th-stat">
            <div className="th-stat-label">Góp quỹ</div>
            <div className="th-stat-val">{fmtUsd(summary.totalContributionsUsd)}</div>
          </div>
          <div className="th-stat">
            <div className="th-stat-label">Nạp camp</div>
            <div className="th-stat-val">{fmtUsd(summary.totalTopupsUsd)}</div>
          </div>
        </div>
      </div>

      <div className="th-grid-layout">
        {/* Zone 1: Contributions */}
        <section className="th-zone th-zone-gop">
          <div className="th-panel">
            <div className="th-panel-title">
              <span>Số Tiền Góp Quỹ <span className="th-panel-subtitle">Fund contributions · D114 người góp = FOUNDER+ workspace</span></span>
              {/* K4 · FUND v2 (D114): thêm khoản góp yêu cầu FOUNDER+ (server BẮT BUỘC kiểm contributorUserId).
                  canWrite (LEADER+) đủ để MỞ nút (đỡ ma sát UI), server sẽ 400 nếu contributorUserId
                  không phải FOUNDER+ workspace hiện tại — client chỉ đỡ ma sát, KHÔNG phải cổng. */}
              {canWrite && (
                <div className="th-panel-actions">
                  <button className="th-btn-mini th-btn-primary" onClick={() => setShowContribForm(true)}>
                    + Thêm
                  </button>
                </div>
              )}
            </div>
            <div className="th-grid" style={{ height: 300 }}>
              <PlainTable
                rows={contribSorted}
                cols={contribCols}
                sortKey={contribSort.sortKey}
                sortDir={contribSort.sortDir}
                toggleSort={contribSort.toggleSort}
                height="100%"
              />
            </div>
            <div className="th-summary-bar">
              <span className="th-stat-inline">
                <span className="th-label">Rows</span>
                <span className="th-val">{contributions.length}</span>
              </span>
              <span className="th-stat-inline">
                <span className="th-label">Total USD</span>
                <span className="th-val">{fmtUsd(summary.totalContributionsUsd)}</span>
              </span>
            </div>
          </div>
        </section>

        {/* Zone 2: Monthly recap */}
        <section className="th-zone th-zone-tonghop">
          <div className="th-panel">
            <div className="th-panel-title">
              <span>Tổng Hợp Thu-Chi <span className="th-panel-subtitle">Monthly recap (USD normalized)</span></span>
            </div>
            <div className="th-grid" style={{ height: 520 }}>
              <PlainTable
                rows={monthlySorted}
                cols={monthlyCols}
                sortKey={monthlySort.sortKey}
                sortDir={monthlySort.sortDir}
                toggleSort={monthlySort.toggleSort}
                height="100%"
                rowKey={(r) => r.month}
              />
            </div>
            <div className="th-summary-bar">
              <span className="th-stat-inline"><span className="th-label">Contributions</span><span className="th-val">{fmtUsd(summary.totalContributionsUsd)}</span></span>
              <span className="th-stat-inline"><span className="th-label">Topups</span><span className="th-val">{fmtUsd(summary.totalTopupsUsd)}</span></span>
              <span className="th-stat-inline"><span className="th-label">Δ</span><span className="th-val">{fmtUsd(summary.totalContributionsUsd - summary.totalTopupsUsd - summary.totalExpensesUsd)}</span></span>
            </div>
          </div>
        </section>

        {/* Zone 3: Topup detail */}
        <section className="th-zone th-zone-chitiet">
          <div className="th-panel">
            <div className="th-panel-title">
              <span>Chi Tiết Nạp Tiền <span className="th-panel-subtitle">Topup ledger · per-transaction</span></span>
              {canWrite && (
                <div className="th-panel-actions">
                  <button className="th-btn-mini th-btn-primary" onClick={() => setShowTopupForm(true)}>
                    + Đợt nạp
                  </button>
                </div>
              )}
            </div>
            <div className="th-grid" style={{ height: 520 }}>
              <PlainTable
                rows={topupSorted}
                cols={topupCols}
                sortKey={topupSort.sortKey}
                sortDir={topupSort.sortDir}
                toggleSort={topupSort.toggleSort}
                height="100%"
              />
            </div>
            <div className="th-summary-bar">
              <span className="th-stat-inline"><span className="th-label">Topups</span><span className="th-val">{topups.length}</span></span>
              <span className="th-stat-inline"><span className="th-label">Total USD</span><span className="th-val">{fmtUsd(summary.totalTopupsUsd)}</span></span>
            </div>
          </div>
        </section>

        {/* Zone 4: Balance matrix */}
        <section className="th-zone th-zone-sodu">
          <div className="th-panel">
            <div className="th-panel-title">
              <span>Số Dư Quỹ <span className="th-panel-subtitle">Aggregate balance</span></span>
            </div>
            <div className="th-grid" style={{ height: 200 }}>
              <PlainTable
                rows={soduRows}
                cols={soduCols}
                sortKey={soduSort.sortKey}
                sortDir={soduSort.sortDir}
                toggleSort={soduSort.toggleSort}
                height="100%"
                rowKey={(r) => r.indicator}
              />
            </div>
          </div>
        </section>

        {/* Zone 5: Withdrawals */}
        <section className="th-zone th-zone-rut">
          <div className="th-panel">
            <div className="th-panel-title">
              <span>Theo Dõi Rút Tiền <span className="th-panel-subtitle">Category "Rút quỹ" expenses</span></span>
            </div>
            <div className="th-grid" style={{ height: 200 }}>
              <PlainTable
                rows={rutSorted}
                cols={rutCols}
                sortKey={rutSort.sortKey}
                sortDir={rutSort.sortDir}
                toggleSort={rutSort.toggleSort}
                height="100%"
              />
            </div>
          </div>
        </section>

        {/* Zone 6 · K3a-v2-FIX-2 · V-F2-2 · Rate Tháng ma trận đọc được */}
        <RateMatrixZone rateMatrix={rateMatrix} />

        {/* K4 · FUND v2 · Zone 7 · Quỹ Giữ per người (D69 · D39 · D114f) */}
        <section className="th-zone th-zone-holdings">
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
            founders={founders}
          />
        </section>

        {/* K4 · FUND v2 · Zone 8 · ProfitSplit ledger (D38 · D72) */}
        <section className="th-zone th-zone-profit-split">
          <ProfitSplitPanel
            initialRows={profitSplits}
            founders={founders}
            canManage={canManageContrib}
            onRowsChange={setProfitSplits}
          />
        </section>
      </div>

      {/* K3a-v2-FIX-2 · V-F2-1 + V-F2-5 · form modal (chỉ mount khi mở) */}
      {showTopupForm && (
        <TopupFormModal
          accountTypes={accountTypes}
          currencies={currencies}
          affiliateOffers={affiliateOffers}
          onCreated={onTopupCreated}
          onClose={() => setShowTopupForm(false)}
        />
      )}
      {showContribForm && (
        <ContribFormModal
          founders={founders}
          onCreated={onContribCreated}
          onClose={() => setShowContribForm(false)}
        />
      )}
    </div>
  );
}
