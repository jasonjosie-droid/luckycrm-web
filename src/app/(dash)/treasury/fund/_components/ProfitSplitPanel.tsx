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

      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>Tháng</th>
              <th style={{ width: 160 }}>Người nhận</th>
              <th style={{ width: 150, textAlign: 'right' }}>Số tiền (VNĐ)</th>
              <th style={{ width: 150 }}>Chuyển vốn góp?</th>
              <th>Ghi chú</th>
              {canManage && <th style={{ width: 88 }}></th>}
            </tr>
          </thead>
          <tbody>
            {adding && canManage && (
              <LedgerRowInputTr
                colCount={canManage ? 6 : 5}
                onSubmit={submitAddRow}
                onCancel={cancelAddRow}
                busy={busy}
                error={error}
                firstInputRef={firstRef}
              >
                <td>
                  <input
                    ref={firstRef as React.RefObject<HTMLInputElement>}
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy}
                  />
                </td>
                <td>
                  <select value={contributorUserId} onChange={(e) => setContributorUserId(e.target.value)} className="lp-input w-full" disabled={busy}>
                    <option value="">— Chọn —</option>
                    {founders.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input type="number" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="lp-input w-full" style={{ textAlign: 'right' }} placeholder="0" disabled={busy} />
                </td>
                <td>
                  <label className="text-sm flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" className="lp-checkbox" checked={toCapital} onChange={(e) => setToCapital(e.target.checked)} disabled={busy} />
                    <span>{toCapital ? 'Vốn góp (D72)' : 'Chia về túi'}</span>
                  </label>
                </td>
                <td>
                  <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="lp-input w-full" placeholder="Ghi chú (tuỳ chọn)" disabled={busy} />
                </td>
                <td>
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
                </td>
              </LedgerRowInputTr>
            )}

            {rows.length === 0 && !adding && (
              <tr>
                <td colSpan={canManage ? 6 : 5} className="th-ledger-empty">Chưa có lần chia lãi nào.</td>
              </tr>
            )}

            {rows.map((r) => {
              const isConfirming = del.confirmingId === r.id;
              const isDeleting = del.deletingId === r.id;
              if (isConfirming) {
                return (
                  <tr key={r.id} className="th-ledger-confirm-row">
                    <td colSpan={canManage ? 6 : 5}>
                      <div className="th-ledger-confirm-inner">
                        <span className="th-ledger-confirm-msg">Xoá lần chia lãi tháng {r.month} · {fmtVnd(r.amount)}?</span>
                        <div className="th-ledger-actions">
                          <button
                            type="button"
                            className="th-btn-mini th-btn-danger"
                            onClick={() => performDelete(r.id)}
                            disabled={isDeleting}
                          >{isDeleting ? '…' : 'Xoá'}</button>
                          <button
                            type="button"
                            className="th-btn-mini"
                            onClick={del.cancel}
                            disabled={isDeleting}
                          >Huỷ</button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              }
              return (
                <tr key={r.id}>
                  <td>{r.month}</td>
                  <td>{namesByUid.get(r.contributorUserId) || `người dùng đã xoá (#${r.contributorUserId})`}</td>
                  <td style={{ textAlign: 'right' }}>{fmtVnd(r.amount)}</td>
                  <td>
                    <label className="text-sm flex items-center gap-2" style={{ cursor: canManage ? 'pointer' : 'default' }}>
                      <input type="checkbox" className="lp-checkbox" checked={r.toCapital} onChange={() => toggleCapital(r)} disabled={!canManage || busy} />
                      <span>{r.toCapital ? 'Vốn góp' : 'Chia về túi'}</span>
                    </label>
                  </td>
                  <td>{r.note || ''}</td>
                  {canManage && (
                    <td>
                      <button type="button" className="th-btn-mini" onClick={() => del.askDelete(r.id)}>Xoá</button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {error && !adding && (
          <div className="th-ledger-error" role="alert">{error}</div>
        )}
      </div>
    </div>
  );
}
