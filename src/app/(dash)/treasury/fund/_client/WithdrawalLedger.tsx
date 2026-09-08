'use client';

// K4b · Tầng 2 tab "Rút tiền" — sổ ghi cho Expense category='Rút quỹ' (D115(1)).
//
// KHÔNG đẻ bảng thứ hai — dùng chung `Expense` với `category='Rút quỹ'` (D115 chốt).
// Cùng khuôn nhập kiểu sổ với ContributionLedger. Ô Người = dropdown FOUNDER+ —
// paidBy = tên đã chọn (D116 · ánh xạ text-mềm để tính "Đã rút per người").
//
// D116b · HAI LỚP QUYỀN:
//   - Cửa + Thêm mở cho LEADER+ (canWrite · route expense POST đã có sẵn STAFF+
//     nhưng K4b tuân theo D92 "sàn ghi quỹ = LEADER" — chỉ hiện nút cho LEADER+).
//   - Ô chọn Người liệt kê FOUNDER+ (D114 · props founders).
//
// Hàng tổng ĐẶT TRÊN dữ liệu (V3 · D115a①).

import { useMemo, useRef, useState } from 'react';
import { LedgerRowInputTr, useInRowDeleteConfirm } from '@/components/treasury/ledger/LedgerRowInput';
// K-TREASURY-FUND-V2-α (D383): name-hashed avatar bubble — REUSE (vế⑤), same
// utility ContributionLedger.tsx now consumes for spec:236/276 avatar parity.
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';
// K-TREASURY-FUND-V2-α (D383 · kt-ui-law G-07 · UI_LAW X-12): app-wide date
// formatter — raw `.slice(0,10)` on an ISO string rendered into UI is BLOCKED.
import { fmtDate } from '@/lib/format';

export type FounderOption = { id: number; name: string; email: string };

export type WithdrawalRow = {
  id: number;
  date: string;
  amount: string;
  currency: string;
  description: string;
  paidBy: string;
  paidByUserId: number | null;   // K4c · D117 · ưu tiên khi có
  note: string | null;
  category: string;
  workspaceId: number | null;
};

type Props = {
  rows: WithdrawalRow[];
  founders: FounderOption[];
  canAdd: boolean;
  canDelete: boolean;
  onChange: (rows: WithdrawalRow[]) => void;
};

function todayVN(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const fmtVnd = (v: number | string | null | undefined) =>
  v == null || v === '' ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');

export default function WithdrawalLedger({ rows, founders, canAdd, canDelete, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState(todayVN());
  const [paidByUserIdStr, setPaidByUserIdStr] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  const namesByUid = useMemo(() => {
    const map = new Map<number, string>();
    for (const f of founders) map.set(f.id, f.name);
    return map;
  }, [founders]);

  const totalVnd = useMemo(() => {
    let s = 0;
    for (const r of rows) {
      if ((r.currency || 'VND').toUpperCase() !== 'VND') continue;
      const n = Number(r.amount);
      if (Number.isFinite(n)) s += n;
    }
    return s;
  }, [rows]);

  const noFounders = founders.length < 1;

  function openAddRow() {
    if (!canAdd) return;
    setDate(todayVN());
    setPaidByUserIdStr('');
    setAmount('');
    setDescription('');
    setError(null);
    setAdding(true);
  }

  function cancelAddRow() {
    setAdding(false);
    setError(null);
  }

  async function submitAddRow() {
    setError(null);
    if (!date) { setError('Ngày bắt buộc'); return; }
    const uid = Number(paidByUserIdStr);
    if (!Number.isFinite(uid) || uid <= 0) { setError('Chọn Người rút'); return; }
    const amountN = Number(String(amount).replace(/[,\s]/g, ''));
    if (!(amountN > 0)) { setError('Số tiền phải > 0'); return; }
    if (!description.trim()) { setError('Lý do rút bắt buộc'); return; }

    // K4c · V3b · đường ghi MỚI luôn set paidByUserId. paidBy giữ text (fallback dòng cũ).
    const paidByName = namesByUid.get(uid) ?? '';
    setBusy(true);
    try {
      const res = await fetch('/api/treasury/expense', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date, amount: amountN, currency: 'VND', category: 'Rút quỹ',
          description, paidBy: paidByName, paidByUserId: uid,
          isPersonalAdvance: false, note: null,
        }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      onChange([j.row as WithdrawalRow, ...rows]);
      setAmount('');
      setPaidByUserIdStr('');
      setDescription('');
      queueMicrotask(() => firstRef.current?.focus());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const del = useInRowDeleteConfirm();

  async function performDelete(id: number) {
    setError(null);
    await del.doDelete(id, async () => {
      const res = await fetch(`/api/treasury/expense/${id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Lỗi xoá');
      onChange(rows.filter((r) => r.id !== id));
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }

  return (
    <div className="th-ledger">
      <div className="th-ledger-head">
        <div className="th-ledger-summary">
          <span className="th-ledger-summary-label">Tổng đã rút</span>
          <span className="th-ledger-summary-val">{fmtVnd(totalVnd)}</span>
          <span className="th-ledger-summary-count">{rows.length} dòng</span>
        </div>
        {canAdd && !adding && (
          <button type="button" className="th-btn-mini th-btn-primary" onClick={openAddRow} disabled={noFounders}>
            + Thêm dòng
          </button>
        )}
      </div>

      {noFounders && canAdd && (
        <div className="th-ledger-warn">
          <b>CẢNH BÁO:</b> Chưa có FOUNDER — ô Người rút sẽ rỗng.
        </div>
      )}

      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>Ngày</th>
              <th style={{ width: 180 }}>Người rút</th>
              <th style={{ width: 160, textAlign: 'right' }}>Số tiền (VNĐ)</th>
              <th>Lý do</th>
              <th style={{ width: 88 }}></th>
            </tr>
          </thead>
          <tbody>
            {adding && (
              <LedgerRowInputTr
                colCount={5}
                onSubmit={submitAddRow}
                onCancel={cancelAddRow}
                busy={busy}
                error={error}
                firstInputRef={firstRef}
              >
                <td>
                  <input
                    ref={firstRef as React.RefObject<HTMLInputElement>}
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy}
                  />
                </td>
                <td>
                  <select
                    value={paidByUserIdStr}
                    onChange={(e) => setPaidByUserIdStr(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy || noFounders}
                  >
                    <option value="">— Chọn —</option>
                    {founders.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    step="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="lp-input w-full"
                    style={{ textAlign: 'right' }}
                    placeholder="0"
                    disabled={busy}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="lp-input w-full"
                    placeholder="VD: rút chia lãi tháng 7"
                    disabled={busy}
                  />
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
                <td colSpan={5} className="th-ledger-empty">Chưa có lần rút nào.</td>
              </tr>
            )}

            {rows.map((r) => {
              const isConfirming = del.confirmingId === r.id;
              const isDeleting = del.deletingId === r.id;
              if (isConfirming) {
                return (
                  <tr key={r.id} className="th-ledger-confirm-row">
                    <td colSpan={5}>
                      <div className="th-ledger-confirm-inner">
                        <span className="th-ledger-confirm-msg">Xoá dòng này? ({r.date} · {r.paidByUserId != null ? (namesByUid.get(r.paidByUserId) ?? `#${r.paidByUserId}`) : r.paidBy} · {fmtVnd(r.amount)})</span>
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
              // V3b · ưu tiên đọc id — text chỉ là fallback dòng cũ.
              const payerDisplay = r.paidByUserId != null
                ? (namesByUid.get(r.paidByUserId) ?? `người dùng đã xoá (#${r.paidByUserId})`)
                : (r.paidBy || '—');
              const hue = HUE_STYLES[avatarHue(payerDisplay)];
              return (
                <tr key={r.id}>
                  <td className="tfv2-mono">{fmtDate(r.date)}</td>
                  <td>
                    {payerDisplay !== '—' ? (
                      <span className="tfv2-person-name">
                        <span className="tfv2-avatar-bubble" style={{ background: hue.bg, color: hue.fg }}>{payerDisplay.charAt(0).toUpperCase()}</span>
                        {payerDisplay}
                      </span>
                    ) : '—'}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="tfv2-amount-pill tfv2-amount-pill--neg">↑ −{fmtVnd(r.amount)}</span>
                  </td>
                  <td>{r.description || ''}</td>
                  <td>
                    {canDelete && (
                      <button
                        type="button"
                        className="th-btn-mini"
                        onClick={() => del.askDelete(r.id)}
                      >Xoá</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
