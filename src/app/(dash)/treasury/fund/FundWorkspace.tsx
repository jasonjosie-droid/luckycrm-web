'use client';

import { useMemo, useState, useEffect } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { AllCommunityModule, ModuleRegistry, ColDef, ICellRendererParams } from 'ag-grid-community';
import 'ag-grid-community/styles/ag-grid.css';
import 'ag-grid-community/styles/ag-theme-quartz.css';
import './fund-workspace.css';
import ExplainButton from '@/components/ExplainButton';

ModuleRegistry.registerModules([AllCommunityModule]);

// -------------- Types --------------

type Contribution = {
  id: number;
  date: string;
  amount: string;      // Decimal serialized as string
  currency: string;
  contributor: string;
  rateUsd: string | null;
  note: string | null;
  workspaceId: number | null;
  createdAt: string;
};

type Topup = {
  id: number;
  date: string;
  affiliateOfferId: number;
  cid: string | null;
  accountType: string;
  amount: string;
  currency: string;
  amountUsd: string | null;
  rateUsd: string | null;
  feeAmount: string | null;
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
};

type Props = {
  initialContributions: Contribution[];
  initialTopups: Topup[];
  initialWithdrawals: Withdrawal[];
  initialSummary: Summary;
  sessionRole: string;
};

// -------------- Formatters --------------

const fmtVnd = (v: number | null | undefined) =>
  v == null ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');
const fmtUsd = (v: number | null | undefined) =>
  v == null ? '' : '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
const fmtRate = (v: number | null | undefined) =>
  v == null || v === 0 ? '' : Number(v).toLocaleString('en-US');

const numRenderer =
  (fmt: (v: number | null) => string) =>
  (params: ICellRendererParams) => {
    if (params.value == null || params.value === '') return '<span class="th-num zero">—</span>';
    const n = Number(params.value);
    if (n === 0) return '<span class="th-num zero">0</span>';
    const cls = n < 0 ? 'neg' : 'pos';
    return `<span class="th-num ${cls}">${fmt(n)}</span>`;
  };

const pillRenderer = (params: ICellRendererParams) => {
  if (!params.value) return '';
  const v = String(params.value).toLowerCase();
  const cls = v.includes('deposit') || v.includes('done') || v.includes('paid')
    ? 'ok'
    : v.includes('pending') || v.includes('wait')
    ? 'warn'
    : v.includes('fail') || v.includes('reject')
    ? 'fail'
    : 'ok';
  return `<span class="th-pill ${cls}">${params.value}</span>`;
};

const badgeRenderer = (params: ICellRendererParams) =>
  params.value ? `<span class="th-badge">${params.value}</span>` : '';

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const userRenderer = (params: ICellRendererParams) => {
  if (!params.value) return '';
  const name = String(params.value);
  return `<span class="th-user-tag" data-init="${initials(name)}">${name}</span>`;
};

// -------------- Component --------------

export default function FundWorkspace({
  initialContributions,
  initialTopups,
  initialWithdrawals,
  initialSummary,
  sessionRole,
}: Props) {
  const [contributions, setContributions] = useState(initialContributions);
  const [topups] = useState(initialTopups);
  const [withdrawals] = useState(initialWithdrawals);
  const [summary] = useState(initialSummary);
  const [saving, setSaving] = useState(false);

  const canWrite = ['SYSTEM', 'OWNER', 'ADMIN', 'MANAGER', 'LEADER'].includes(sessionRole);

  // ---- Column definitions ----

  const contribCols = useMemo<ColDef[]>(() => [
    { headerName: '#', valueGetter: (p) => (p.node?.rowIndex ?? 0) + 1, width: 50, cellClass: 'th-num' },
    { headerName: 'Ngày Góp', field: 'date', width: 110, valueFormatter: (p) => (p.value ? String(p.value).slice(0, 10) : '') },
    { headerName: 'Số Tiền', field: 'amount', width: 150, cellRenderer: numRenderer(fmtVnd), editable: canWrite },
    { headerName: 'Tiền tệ', field: 'currency', width: 80, cellRenderer: badgeRenderer },
    { headerName: 'Người Góp', field: 'contributor', width: 120, cellRenderer: userRenderer },
    { headerName: 'Ghi chú', field: 'note', flex: 1, editable: canWrite, minWidth: 140 },
  ], [canWrite]);

  const monthlyRows = useMemo(() => {
    const rows = summary.byMonth.map((m) => ({
      month: m.month,
      contribUsd: m.contributionsUsd,
      expenseUsd: m.expensesUsd,
      topupUsd: m.topupsUsd,
      chenhUsd: m.contributionsUsd - (m.topupsUsd + m.expensesUsd),
    }));
    return rows.length > 0 ? rows : [{ month: '(chưa có data)', contribUsd: 0, expenseUsd: 0, topupUsd: 0, chenhUsd: 0 }];
  }, [summary]);

  const monthlyCols = useMemo<ColDef[]>(() => [
    { headerName: 'Tháng', field: 'month', width: 100, pinned: 'left' },
    { headerName: 'Góp Quỹ (USD)', field: 'contribUsd', width: 130, cellRenderer: numRenderer(fmtUsd) },
    { headerName: 'Nạp Camp (USD)', field: 'topupUsd', width: 140, cellRenderer: numRenderer(fmtUsd) },
    { headerName: 'Chi khác (USD)', field: 'expenseUsd', width: 140, cellRenderer: numRenderer(fmtUsd) },
    { headerName: 'Chênh Lệch (USD)', field: 'chenhUsd', width: 150, cellRenderer: numRenderer(fmtUsd) },
  ], []);

  const topupCols = useMemo<ColDef[]>(() => [
    { headerName: 'Ngày', field: 'date', width: 100, pinned: 'left',
      valueFormatter: (p) => (p.value ? String(p.value).slice(0, 10) : '') },
    { headerName: 'CID', field: 'cid', width: 110, cellRenderer: badgeRenderer },
    { headerName: 'TK', field: 'accountType', width: 70, cellRenderer: badgeRenderer },
    { headerName: 'Quỹ Ads', field: 'amountUsd', width: 100, cellRenderer: numRenderer(fmtUsd) },
    { headerName: 'Chuyển', field: 'amount', width: 100, cellRenderer: numRenderer(fmtUsd) },
    { headerName: 'Phí', field: 'feeAmount', width: 80, cellRenderer: numRenderer(fmtUsd) },
    { headerName: 'Rate', field: 'rateUsd', width: 90, cellRenderer: numRenderer(fmtRate) },
    { headerName: 'Status', field: 'status', width: 100, cellRenderer: pillRenderer },
    { headerName: 'Pay', field: 'paidBy', width: 110, cellRenderer: userRenderer },
    { headerName: 'Note', field: 'note', flex: 1, editable: canWrite, minWidth: 140 },
  ], [canWrite]);

  const soduRows = useMemo(() => {
    const totalContribUsd = summary.totalContributionsUsd;
    const totalTopupUsd = summary.totalTopupsUsd;
    const totalExpenseUsd = summary.totalExpensesUsd;
    const totalCommissionUsd = summary.totalCommissionsUsd;
    return [
      { indicator: 'Total Góp Quỹ (USD)', value: totalContribUsd },
      { indicator: 'Total Nạp Camp (USD)', value: totalTopupUsd },
      { indicator: 'Total Chi Ops (USD)', value: totalExpenseUsd },
      { indicator: 'Total Commission (USD)', value: totalCommissionUsd },
      { indicator: 'Số Dư Ròng (USD)', value: summary.netBalanceUsd },
    ];
  }, [summary]);

  const soduCols = useMemo<ColDef[]>(() => [
    { headerName: 'Chỉ số', field: 'indicator', width: 220, pinned: 'left' },
    { headerName: 'Giá trị', field: 'value', flex: 1, cellRenderer: numRenderer(fmtUsd) },
  ], []);

  const rutCols = useMemo<ColDef[]>(() => [
    { headerName: '#', valueGetter: (p) => (p.node?.rowIndex ?? 0) + 1, width: 50 },
    { headerName: 'Ngày', field: 'date', width: 100, valueFormatter: (p) => (p.value ? String(p.value).slice(0, 10) : '') },
    { headerName: 'Người rút', field: 'paidBy', width: 120, cellRenderer: userRenderer },
    { headerName: 'Số tiền', field: 'amount', width: 130, cellRenderer: numRenderer(fmtVnd) },
    { headerName: 'Lý do', field: 'description', flex: 1, minWidth: 160 },
  ], []);

  const rutRowsSafe = withdrawals.length > 0 ? withdrawals : [
    { id: -1, date: '', paidBy: '', amount: null as unknown as string, description: '(chưa có phát sinh)', currency: '', note: null },
  ];

  // ---- Create handlers ----

  async function addContribution() {
    if (!canWrite) return;
    const date = prompt('Ngày (YYYY-MM-DD)', new Date().toISOString().slice(0, 10));
    if (!date) return;
    const amountStr = prompt('Số tiền (VNĐ, số nguyên)', '5000000');
    if (!amountStr) return;
    const contributor = prompt('Người góp', 'Jason');
    if (!contributor) return;
    const note = prompt('Ghi chú (optional)', '') || null;

    setSaving(true);
    try {
      const res = await fetch('/api/treasury/fund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, amount: Number(amountStr), currency: 'VND', contributor, note }),
      });
      const j = await res.json();
      if (j.ok) {
        setContributions((prev) => [j.row, ...prev]);
      } else {
        alert('Lỗi: ' + (j.error || 'unknown'));
      }
    } finally {
      setSaving(false);
    }
  }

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
              <span>Số Tiền Góp Quỹ <span className="th-panel-subtitle">Fund contributions</span></span>
              {canWrite && (
                <div className="th-panel-actions">
                  <button className="th-btn-mini th-btn-primary" onClick={addContribution} disabled={saving}>
                    {saving ? '...' : '+ Thêm'}
                  </button>
                </div>
              )}
            </div>
            <div className="ag-theme-quartz th-grid" style={{ height: 300 }}>
              <AgGridReact
                rowData={contributions}
                columnDefs={contribCols}
                defaultColDef={{ resizable: true, sortable: true }}
                animateRows
                rowSelection="single"
                stopEditingWhenCellsLoseFocus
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
            <div className="ag-theme-quartz th-grid" style={{ height: 520 }}>
              <AgGridReact
                rowData={monthlyRows}
                columnDefs={monthlyCols}
                defaultColDef={{ resizable: true, sortable: true }}
                animateRows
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
            </div>
            <div className="ag-theme-quartz th-grid" style={{ height: 520 }}>
              <AgGridReact
                rowData={topups}
                columnDefs={topupCols}
                defaultColDef={{ resizable: true, sortable: true }}
                animateRows
                rowSelection="single"
                stopEditingWhenCellsLoseFocus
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
            <div className="ag-theme-quartz th-grid" style={{ height: 200 }}>
              <AgGridReact
                rowData={soduRows}
                columnDefs={soduCols}
                defaultColDef={{ resizable: true }}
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
            <div className="ag-theme-quartz th-grid" style={{ height: 200 }}>
              <AgGridReact
                rowData={rutRowsSafe}
                columnDefs={rutCols}
                defaultColDef={{ resizable: true, sortable: true }}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
