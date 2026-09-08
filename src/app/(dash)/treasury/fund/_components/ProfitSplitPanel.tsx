'use client';

// K4 · FUND v2 · M10 · ProfitSplit UI (D38 · D72 · D114f).
// K4b · REFACTOR (D116) — chuyển sang nhập kiểu sổ · bỏ confirm() (D92 · D99).
//
// Chia lãi THÁNG × NGƯỜI (D38). Tick "chuyển thành vốn góp" từng lần (D72).
//   - Có tick ⇒ phần lãi TÍNH VÀO Quỹ Giữ theo công thức SUY RA:
//     Quỹ Giữ(X) = Σ FundContribution(X) + Σ ProfitSplit(X, toCapital=true)
//     (D114f · MASTER chọn suy ra thay vì tự đẻ dòng FundContribution — LUẬT MẸ)
//   - Bỏ tick ⇒ Quỹ Giữ GIẢM ĐÚNG khoản đó (đối chứng test hành vi).
//
// Quyền tạo/sửa/xoá: FOUNDER+ (server kiểm) — panel này CHỈ hiện đủ UI khi
// canManage. Ô người nhận nạp từ FOUNDER+ workspace hiện tại (props · server đã kiểm).
// K4b: xoá xác nhận TRONG HÀNG (khuôn LedgerRowInput), không `confirm()`.

import { useMemo, useRef, useState } from 'react';
import { LedgerRowInputTr, useInRowDeleteConfirm } from '@/components/treasury/ledger/LedgerRowInput';

export type FounderOption = { id: number; name: string; email: string };

export type ProfitSplitRow = {
  id: number;
  workspaceId: number;
  month: string;
  contributorUserId: number;
  amount: string;
  toCapital: boolean;
  note: string | null;
  createdAt: string;
};

type Props = {
  initialRows: ProfitSplitRow[];
  founders: FounderOption[];
  canManage: boolean;
  onRowsChange?: (rows: ProfitSplitRow[]) => void;
};

const fmtVnd = (v: number | string | null | undefined) =>
  v == null || v === '' ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');

function thisMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function ProfitSplitPanel({ initialRows, founders, canManage, onRowsChange }: Props) {
  const [rows, setRows] = useState<ProfitSplitRow[]>(initialRows);
  const [adding, setAdding] = useState(false);
  const [month, setMonth] = useState(thisMonthKey());
  const [contributorUserId, setContributorUserId] = useState('');
  const [amount, setAmount] = useState('');
  const [toCapital, setToCapital] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  const namesByUid = useMemo(() => {
    const map = new Map<number, string>();
    for (const f of founders) map.set(f.id, f.name);
    return map;
  }, [founders]);

  const totalCapitalVnd = useMemo(() => {
    let s = 0;
    for (const r of rows) {
      if (!r.toCapital) continue;
      const n = Number(r.amount);
      if (Number.isFinite(n)) s += n;
    }
    return s;
  }, [rows]);

  function updateRows(next: ProfitSplitRow[]) {
    setRows(next);
    onRowsChange?.(next);
  }

  function openAddRow() {
    if (!canManage) return;
    setMonth(thisMonthKey());
    setContributorUserId('');
    setAmount('');
    setToCapital(true);
    setNote('');
    setError(null);
    setAdding(true);
  }

  function cancelAddRow() {
    setAdding(false);
    setError(null);
  }

  async function submitAddRow() {
    setError(null);
    const uid = Number(contributorUserId);
    const amt = Number(String(amount).replace(/[,\s]/g, ''));
    if (!/^\d{4}-\d{2}$/.test(month)) { setError('Tháng phải YYYY-MM'); return; }
    if (!Number.isFinite(uid) || uid <= 0) { setError('Chọn người nhận'); return; }
    if (!(amt > 0)) { setError('Số tiền phải > 0'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/treasury/profit-split', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month, contributorUserId: uid, amount: amt, toCapital, note: note || null }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      updateRows([j.row as ProfitSplitRow, ...rows]);
      setAmount('');
      setContributorUserId('');
      setNote('');
      queueMicrotask(() => firstRef.current?.focus());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleCapital(row: ProfitSplitRow) {
    if (!canManage) return;
    const next = !row.toCapital;
    setBusy(true);
    try {
      const res = await fetch(`/api/treasury/profit-split/${row.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toCapital: next }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      updateRows(rows.map((r) => (r.id === row.id ? { ...r, toCapital: next } : r)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const del = useInRowDeleteConfirm();

  async function performDelete(id: number) {
    if (!canManage) return;
    setError(null);
    await del.doDelete(id, async () => {
      const res = await fetch(`/api/treasury/profit-split/${id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Lỗi xoá');
      updateRows(rows.filter((r) => r.id !== id));
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }

  // K-TREASURY-FUND-V2-HF-α · V-7 + A09 · chip strip display (spec:304-315).
  // Table structure was the 4th <table> on the page and drove A09 fail (spec 3).
  // Rewritten to chip-strip <div> layout. CRUD preserved:
  //   · "+ Chia lãi" opens inline add form as chip-shaped fieldset (not <tr>)
  //   · Per-chip: click "Vốn góp"/"Chia về túi" pill toggles toCapital
  //   · Per-chip trash button opens inline confirm (chip flips to confirm mode)
  // FOUNDER+ gate (canManage) unchanged; POST /api/treasury/profit-split
  // unchanged; row data model unchanged. Only render shape changes.
  return (
    <div className="th-ledger">
      <div className="th-ledger-head">
        <div className="th-ledger-summary">
          <span className="th-ledger-summary-label">Vốn góp (tick)</span>
          <span className="th-ledger-summary-val">{fmtVnd(totalCapitalVnd)}</span>
          <span className="th-ledger-summary-count">{rows.length} lần chia</span>
        </div>
        {canManage && !adding && (
          <button type="button" className="th-btn-mini th-btn-primary" onClick={openAddRow}>
            + Chia lãi
          </button>
        )}
      </div>

      {adding && canManage && (
        <div className="tfv2-profit-add" role="group" aria-label="Thêm lần chia lãi">
          <input
            ref={firstRef as React.RefObject<HTMLInputElement>}
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="lp-input"
            disabled={busy}
            aria-label="Tháng"
            style={{ minWidth: 110 }}
          />
          <select
            value={contributorUserId}
            onChange={(e) => setContributorUserId(e.target.value)}
            className="lp-input"
            disabled={busy}
            aria-label="Người nhận"
            style={{ minWidth: 140 }}
          >
            <option value="">— Chọn người —</option>
            {founders.map((f) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
          <input
            type="number"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="lp-input"
            style={{ textAlign: 'right', minWidth: 130 }}
            placeholder="Số tiền (VNĐ)"
            disabled={busy}
            aria-label="Số tiền"
          />
          <label className="text-sm flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="lp-checkbox" checked={toCapital} onChange={(e) => setToCapital(e.target.checked)} disabled={busy} />
            <span>{toCapital ? 'Vốn góp' : 'Chia về túi'}</span>
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="lp-input"
            style={{ flex: 1, minWidth: 120 }}
            placeholder="Ghi chú (tuỳ chọn)"
            disabled={busy}
            aria-label="Ghi chú"
          />
          <div className="th-ledger-actions">
            <button
              type="button"
              className="th-btn-mini th-btn-primary"
              onClick={submitAddRow}
              disabled={busy}
              title="Ctrl+Enter để lưu"
            >
              {busy ? '…' : 'Lưu'}
            </button>
            <button
              type="button"
              className="th-btn-mini"
              onClick={cancelAddRow}
              disabled={busy}
              title="Esc để huỷ"
            >
              Huỷ
            </button>
          </div>
          {error && (
            <div className="th-ledger-error" role="alert" style={{ flexBasis: '100%' }}>{error}</div>
          )}
        </div>
      )}

      {rows.length === 0 && !adding ? (
        <div className="tfv2-profit-chips-empty">Chưa có lần chia lãi nào.</div>
      ) : (
        <div className="tfv2-profit-chips">
          {rows.map((r) => {
            const isConfirming = del.confirmingId === r.id;
            const isDeleting = del.deletingId === r.id;
            const name = namesByUid.get(r.contributorUserId) || `người dùng đã xoá (#${r.contributorUserId})`;
            if (isConfirming) {
              return (
                <span key={r.id} className="tfv2-profit-chip tfv2-profit-chip--confirm" role="alertdialog" aria-label={`Xoá lần chia ${r.month}?`}>
                  Xoá {r.month} · {fmtVnd(r.amount)}?
                  <button
                    type="button"
                    className="th-btn-mini th-btn-danger"
                    onClick={() => performDelete(r.id)}
                    disabled={isDeleting}
                    style={{ marginLeft: 6 }}
                  >{isDeleting ? '…' : 'Xoá'}</button>
                  <button
                    type="button"
                    className="th-btn-mini"
                    onClick={del.cancel}
                    disabled={isDeleting}
                  >Huỷ</button>
                </span>
              );
            }
            return (
              <span key={r.id} className="tfv2-profit-chip">
                {r.month} · {name}{' '}
                <b className={r.toCapital ? 'tfv2-profit-chip-amount--pos' : 'tfv2-profit-chip-amount--neutral'}>
                  {r.toCapital ? '+' : ''}{fmtVnd(r.amount)}
                </b>
                {canManage ? (
                  <button
                    type="button"
                    onClick={() => toggleCapital(r)}
                    disabled={busy}
                    className={r.toCapital ? 'tfv2-profit-chip-tag--in' : 'tfv2-profit-chip-tag--out'}
                    title={r.toCapital ? 'Đang tick vào vốn — click để đổi thành rút mặt' : 'Đang rút mặt — click để tick vào vốn'}
                    style={{ cursor: 'pointer', border: 0 }}
                  >
                    {r.toCapital ? 'nhập quỹ' : 'rút mặt'}
                  </button>
                ) : (
                  <span className={r.toCapital ? 'tfv2-profit-chip-tag--in' : 'tfv2-profit-chip-tag--out'}>
                    {r.toCapital ? 'nhập quỹ' : 'rút mặt'}
                  </span>
                )}
                {r.note && <span className="tfv2-profit-chip-note" title={r.note} style={{ color: 'var(--fg-muted)', fontSize: 11 }}>· {r.note}</span>}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => del.askDelete(r.id)}
                    aria-label="Xoá"
                    title="Xoá"
                    style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--fg-muted)', padding: 0, marginLeft: 2 }}
                  >×</button>
                )}
              </span>
            );
          })}
        </div>
      )}
      {error && !adding && (
        <div className="th-ledger-error" role="alert">{error}</div>
      )}
    </div>
  );
}
