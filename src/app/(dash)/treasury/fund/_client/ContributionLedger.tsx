'use client';

// K4b · Tầng 2 tab "Góp quỹ" — sổ ghi hằng ngày cho FundContribution.
//
// Bảng nhập kiểu sổ (V5): + Thêm mở hàng NGAY TRONG BẢNG. Enter lưu · Esc huỷ ·
// Tab sang ô kế. Lưu xong ⇒ hàng nhập TỰ MỞ, con trỏ về ô đầu (chain-entry).
// Xoá: xác nhận trong CHÍNH hàng đó (D92 cấm confirm()).
//
// D116b · HAI LỚP QUYỀN:
//   - Cửa + Thêm mở cho LEADER+ (canWrite = TREASURY_WRITE · D92)
//   - Ô chọn Người liệt kê FOUNDER+ (D114 · props founders)
//   Server kiểm lại (route.ts) — client chỉ đỡ ma sát.
//
// Hàng tổng ĐẶT TRÊN dữ liệu (V3 · D115a①), thay cho th-summary-bar ở đáy.

import { useMemo, useRef, useState } from 'react';
import { LedgerRowInputTr, useInRowDeleteConfirm } from '@/components/treasury/ledger/LedgerRowInput';
// K-TREASURY-FUND-V2-α (D383): name-hashed avatar bubble — REUSE (vế⑤ dễ thừa
// kế), same utility already consuming K-DASH-V2/K-AFFOFF-V2 tokens for person
// avatars (spec:236/276 Jason/Minh/Hà circular initials). No new color logic.
import { avatarHue, HUE_STYLES } from '@/lib/color-hash';
// K-TREASURY-FUND-V2-α (D383 · kt-ui-law G-07 · UI_LAW X-12): app-wide date
// formatter — raw `.slice(0,10)` on an ISO string rendered into UI is BLOCKED.
import { fmtDate } from '@/lib/format';

export type FounderOption = { id: number; name: string; email: string };

export type ContributionRow = {
  id: number;
  date: string;
  amount: string;
  currency: string;
  contributorUserId: number | null;
  rateUsd: string | null;
  note: string | null;
  workspaceId: number | null;
  createdAt: string;
};

type Props = {
  rows: ContributionRow[];
  founders: FounderOption[];
  canAdd: boolean;                 // cửa + Thêm — LEADER+ (D92)
  canDelete: boolean;              // xoá tại chỗ · dùng cùng cửa canAdd
  onChange: (rows: ContributionRow[]) => void;
};

function todayVN(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const fmtVnd = (v: number | string | null | undefined) =>
  v == null || v === '' ? '' : '₫' + Math.round(Number(v)).toLocaleString('en-US');

export default function ContributionLedger({ rows, founders, canAdd, canDelete, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState(todayVN());
  const [contributorUserId, setContributorUserId] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [note, setNote] = useState<string>('');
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
    setContributorUserId('');
    setAmount('');
    setNote('');
    setError(null);
    setAdding(true);
    // firstInputRef sẽ được autoFocus ở LedgerRowInputTr.useEffect
  }

  function cancelAddRow() {
    setAdding(false);
    setError(null);
  }

  async function submitAddRow() {
    setError(null);
    if (!date) { setError('Ngày bắt buộc'); return; }
    const uid = Number(contributorUserId);
    if (!Number.isFinite(uid) || uid <= 0) { setError('Chọn Người góp'); return; }
    const amountN = Number(String(amount).replace(/[,\s]/g, ''));
    if (!(amountN > 0)) { setError('Số tiền phải > 0'); return; }

    setBusy(true);
    try {
      const res = await fetch('/api/treasury/fund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, amount: amountN, currency: 'VND', contributorUserId: uid, note: note || null }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      // Chain-entry: prepend row, reset input, giữ hàng nhập mở, focus ô đầu.
      onChange([j.row as ContributionRow, ...rows]);
      setAmount('');
      setContributorUserId('');
      setNote('');
      // date giữ nguyên — người ta thường nhập nhiều dòng cùng ngày.
      // firstInputRef effect sẽ focus lại khi giá trị date/contributor thay đổi;
      // ép focus qua ref.current.focus() sau khi state update.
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
      const res = await fetch(`/api/treasury/fund/${id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Lỗi xoá');
      onChange(rows.filter((r) => r.id !== id));
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }

  return (
    <div className="th-ledger">
      <div className="th-ledger-head">
        <div className="th-ledger-summary">
          <span className="th-ledger-summary-label">Tổng</span>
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
          <b>CẢNH BÁO:</b> Workspace này chưa có FOUNDER — tạo tài khoản ở /users rồi gán vai FOUNDER ở /workspaces.
        </div>
      )}

      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>Ngày</th>
              <th style={{ width: 180 }}>Người góp</th>
              <th style={{ width: 160, textAlign: 'right' }}>Số tiền (VNĐ)</th>
              <th>Ghi chú</th>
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
                    value={contributorUserId}
                    onChange={(e) => setContributorUserId(e.target.value)}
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
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="lp-input w-full"
                    placeholder="Ghi chú (tuỳ chọn)"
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
                <td colSpan={5} className="th-ledger-empty">Chưa có khoản góp nào.</td>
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
                        <span className="th-ledger-confirm-msg">Xoá dòng này? ({r.date} · {fmtVnd(r.amount)})</span>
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
              const personName = r.contributorUserId != null ? (namesByUid.get(r.contributorUserId) ?? `người dùng đã xoá (#${r.contributorUserId})`) : null;
              const hue = HUE_STYLES[avatarHue(personName)];
              return (
                <tr key={r.id}>
                  <td className="tfv2-mono">{fmtDate(r.date)}</td>
                  <td>
                    {personName ? (
                      <span className="tfv2-person-name">
                        <span className="tfv2-avatar-bubble" style={{ background: hue.bg, color: hue.fg }}>{personName.charAt(0).toUpperCase()}</span>
                        {personName}
                      </span>
                    ) : '—'}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <span className="tfv2-amount-pill tfv2-amount-pill--pos">↓ +{fmtVnd(r.amount)}</span>
                  </td>
                  <td>{r.note || ''}</td>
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
