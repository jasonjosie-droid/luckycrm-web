'use client';

// K4c · D117 · Tầng 2 tab "Chi phí" — sổ ghi Expense (mọi category ≠ 'Rút quỹ').
//
// Dùng lại nguyên bộ ledger K4b (LedgerRowInput · in-row delete confirm · Enter/Esc/
// Tab · lưu xong mở hàng mới). LUẬT MẸ: KHÔNG dựng ledger thứ hai.
//
// D117(a) · tick "Ứng cá nhân" ⇒ hiện ô chọn AI ỨNG (FOUNDER+) · ⇒ khoản này
// SUY vào Quỹ Giữ của người được chọn (không đẻ dòng FundContribution).
//
// D117(c) · HAI CỜ VUÔNG GÓC — K4c CHỈ đụng isPersonalAdvance. `excludeFromFund`
// là câu hỏi KHÁC (M4 · K5 · trừ/không trừ vào lãi/lỗ quỹ chung).
//
// D116(b) · HAI LỚP QUYỀN:
//   - Cửa + Thêm mở cho LEADER+ (canWrite = TREASURY_WRITE · D92)
//   - Ô chọn "ai ứng" chỉ liệt kê FOUNDER+ (D114)
//   Server kiểm lại: isPersonalAdvance=true ⇒ paidByUserId phải là FOUNDER+ workspace.
//
// V4 · TÁCH TRUY VẤN: tab này KHÔNG hiển thị dòng category='Rút quỹ' — chúng
// thuộc WithdrawalLedger. Một dòng Expense chỉ xuất hiện ở đúng MỘT tab.

import { useMemo, useRef, useState } from 'react';
import { LedgerRowInputTr, useInRowDeleteConfirm } from './LedgerRowInput';

export type FounderOption = { id: number; name: string; email: string };

export type ExpenseRow = {
  id: number;
  date: string;
  category: string;
  description: string;
  amount: string;
  currency: string;
  paidBy: string;
  paidByUserId: number | null;
  isPersonalAdvance: boolean;
  note: string | null;
  workspaceId: number | null;
};

type Props = {
  rows: ExpenseRow[];
  categories: string[];         // Taxonomy kind='EXPENSE_CATEGORY' (K7a-v2)
  founders: FounderOption[];
  canAdd: boolean;              // LEADER+ (D92)
  canDelete: boolean;
  onChange: (rows: ExpenseRow[]) => void;
};

function todayVN(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const fmtVnd = (v: number | string | null | undefined) =>
  v == null || v === '' ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');

export default function ExpenseLedger({ rows, categories, founders, canAdd, canDelete, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState(todayVN());
  const [category, setCategory] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [isPersonalAdvance, setIsPersonalAdvance] = useState(false);
  const [paidByUserId, setPaidByUserId] = useState<string>('');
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

  const advanceVnd = useMemo(() => {
    let s = 0;
    for (const r of rows) {
      if (!r.isPersonalAdvance) continue;
      if ((r.currency || 'VND').toUpperCase() !== 'VND') continue;
      const n = Number(r.amount);
      if (Number.isFinite(n)) s += n;
    }
    return s;
  }, [rows]);

  const noFounders = founders.length < 1;
  const noCategories = categories.length < 1;

  function openAddRow() {
    if (!canAdd) return;
    setDate(todayVN());
    setCategory('');
    setDescription('');
    setAmount('');
    setIsPersonalAdvance(false);
    setPaidByUserId('');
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
    if (!category) { setError('Chọn Danh mục'); return; }
    if (!description.trim()) { setError('Diễn giải bắt buộc'); return; }
    const amountN = Number(String(amount).replace(/[,\s]/g, ''));
    if (!(amountN > 0)) { setError('Số tiền phải > 0'); return; }

    // D117: tick ⇒ paidByUserId bắt buộc (client đỡ ma sát; server kiểm lại).
    const uid = isPersonalAdvance ? Number(paidByUserId) : null;
    if (isPersonalAdvance && (!Number.isFinite(uid) || (uid ?? 0) <= 0)) {
      setError('Tick "Ứng cá nhân" ⇒ chọn Người ứng');
      return;
    }
    // paidBy text mềm: nếu ứng cá nhân, dùng tên founder đã chọn; nếu không, mặc định "Quỹ CK".
    const paidBy = isPersonalAdvance && uid != null ? (namesByUid.get(uid) ?? '') : 'Quỹ CK';

    setBusy(true);
    try {
      const res = await fetch('/api/treasury/expense', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date, amount: amountN, currency: 'VND',
          category, description, paidBy,
          paidByUserId: uid,
          isPersonalAdvance,
          note: null,
        }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      onChange([j.row as ExpenseRow, ...rows]);
      setAmount('');
      setDescription('');
      setIsPersonalAdvance(false);
      setPaidByUserId('');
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
          <span className="th-ledger-summary-label">Tổng chi</span>
          <span className="th-ledger-summary-val">{fmtVnd(totalVnd)}</span>
          <span className="th-ledger-summary-count">{rows.length} dòng</span>
          {advanceVnd > 0 && (
            <span className="th-ledger-summary-count" title="D117 · tick Ứng cá nhân — đã cộng vào Quỹ Giữ người ứng">
              · trong đó ứng cá nhân {fmtVnd(advanceVnd)}
            </span>
          )}
        </div>
        {canAdd && !adding && (
          <button
            type="button"
            className="th-btn-mini th-btn-primary"
            onClick={openAddRow}
            disabled={noCategories}
            title={noCategories ? 'Chưa có danh mục — mở /settings/catalog để thêm' : ''}
          >
            + Thêm
          </button>
        )}
      </div>

      {noCategories && canAdd && (
        <div className="th-ledger-warn">
          <b>CẢNH BÁO:</b> Chưa có danh mục chi. Thêm ở <b>/settings/catalog</b> tab <i>Khoản chi</i> (D37 · D99 vế 2).
        </div>
      )}

      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>Ngày</th>
              <th style={{ width: 140 }}>Danh mục</th>
              <th>Diễn giải</th>
              <th style={{ width: 140, textAlign: 'right' }}>Số tiền (VNĐ)</th>
              <th style={{ width: 180 }}>Ai trả</th>
              <th style={{ width: 88 }}></th>
            </tr>
          </thead>
          <tbody>
            {adding && (
              <LedgerRowInputTr
                colCount={6}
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
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy || noCategories}
                  >
                    <option value="">— Chọn —</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="lp-input w-full"
                    placeholder="VD: Cọc tiền thuê VP"
                    disabled={busy}
                  />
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
                  <label className="th-ledger-tick-inline" title="Tick = khoản này do cá nhân bỏ tiền ra ⇒ Quỹ Giữ của họ tăng thêm (D117)">
                    <input
                      type="checkbox"
                      checked={isPersonalAdvance}
                      onChange={(e) => setIsPersonalAdvance(e.target.checked)}
                      disabled={busy}
                    />
                    <span>Ứng cá nhân</span>
                  </label>
                  {isPersonalAdvance && (
                    <select
                      value={paidByUserId}
                      onChange={(e) => setPaidByUserId(e.target.value)}
                      className="lp-input w-full"
                      style={{ marginTop: 4 }}
                      disabled={busy || noFounders}
                    >
                      <option value="">— Ai ứng —</option>
                      {founders.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  )}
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
                <td colSpan={6} className="th-ledger-empty">Chưa có khoản chi nào (ngoài Rút quỹ).</td>
              </tr>
            )}

            {rows.map((r) => {
              const isConfirming = del.confirmingId === r.id;
              const isDeleting = del.deletingId === r.id;
              if (isConfirming) {
                return (
                  <tr key={r.id} className="th-ledger-confirm-row">
                    <td colSpan={6}>
                      <div className="th-ledger-confirm-inner">
                        <span className="th-ledger-confirm-msg">Xoá dòng này? ({r.date} · {r.category} · {fmtVnd(r.amount)})</span>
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
              // Ưu tiên đọc id (V3b) — text chỉ là fallback dòng cũ.
              const payerDisplay = r.paidByUserId != null
                ? (namesByUid.get(r.paidByUserId) ?? `người dùng đã xoá (#${r.paidByUserId})`)
                : (r.paidBy || '—');
              return (
                <tr key={r.id}>
                  <td>{r.date ? String(r.date).slice(0, 10) : ''}</td>
                  <td>{r.category || '—'}</td>
                  <td>{r.description || ''}</td>
                  <td style={{ textAlign: 'right' }}>{fmtVnd(r.amount)}</td>
                  <td>
                    {r.isPersonalAdvance ? (
                      <span className="th-badge-advance" title="D117 · đã cộng vào Quỹ Giữ của người này">
                        {payerDisplay} · ứng
                      </span>
                    ) : (
                      payerDisplay
                    )}
                  </td>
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
