'use client';

// K9b · V6-A · sổ NƠI GIỮ TIỀN (TreasuryAccount) — khuôn K4b `ContributionLedger`
// + K9a `CustodyLedger` (D40 · D41 · D92b · D99·D100c).
//
// FOUNDER+ mở cửa NHẬP (server chốt qua checkApiRole('FOUNDER')). D92b: CẤM
// prompt/confirm — xác nhận trong CHÍNH hàng đó (khuôn LedgerRowInputTr).
// D41 · danh sách MỞ: `kind` là TEXT tự do, dropdown gợi ý 6 loại + OTHER.
// D99·D100c: xoá account có TreasuryTransfer ref ⇒ soft delete (active=false).

import { useMemo, useRef, useState } from 'react';
import { LedgerRowInputTr, LedgerNoteAndActionsCells, useInRowDeleteConfirm } from '@/components/treasury/ledger/LedgerRowInput';

export type TreasuryAccountRow = {
  id: number;
  kind: string;
  name: string;
  active: boolean;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

type Props = {
  rows: TreasuryAccountRow[];
  canWrite: boolean;
  onChange: (rows: TreasuryAccountRow[]) => void;
};

// Gợi ý 6 kind (D58 · khớp Loại Tiền = nơi giữ) + OTHER. Danh sách MỞ (D41).
const KIND_SUGGEST: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'FUND_VND', label: 'Quỹ VNĐ' },
  { value: 'WALLET_USDT', label: 'Ví USDT (crypto · D58)' },
  { value: 'EWALLET', label: 'Ví điện tử (PIPO/PO · D58)' },
  { value: 'VCC_PROVIDER', label: 'VCC Provider (BIN · D58)' },
  { value: 'AGENCY', label: 'Google Agency' },
  { value: 'GADS', label: 'Google Ads account' },
  { value: 'OTHER', label: 'Khác' },
];

export default function TreasuryAccountLedger({ rows, canWrite, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<string>('WALLET_USDT');
  const [name, setName] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  // Inline edit (in-place rename + toggle active).
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');

  const del = useInRowDeleteConfirm();

  const kindLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const k of KIND_SUGGEST) m.set(k.value, k.label);
    return (v: string) => m.get(v) ?? v;
  }, []);

  function openAddRow() {
    if (!canWrite) return;
    setKind('WALLET_USDT');
    setName('');
    setNote('');
    setError(null);
    setAdding(true);
    queueMicrotask(() => firstRef.current?.focus());
  }
  function cancelAddRow() { setAdding(false); setError(null); }

  async function submitAddRow() {
    setError(null);
    if (!kind.trim()) { setError('Nhập loại nơi giữ'); return; }
    if (!name.trim()) { setError('Nhập tên nơi giữ'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/treasury/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: kind.trim(), name: name.trim(), note: note || null }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      const returned = j.row as TreasuryAccountRow;
      onChange([returned, ...rows]);
      setName('');
      setNote('');
      queueMicrotask(() => firstRef.current?.focus());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function beginEdit(r: TreasuryAccountRow) {
    setEditingId(r.id);
    setEditName(r.name);
    setEditNote(r.note ?? '');
    setError(null);
  }
  function cancelEdit() { setEditingId(null); setError(null); }

  async function saveEdit(id: number) {
    if (!editName.trim()) { setError('Tên nơi giữ không được rỗng'); return; }
    setBusy(true);
    try {
      const res = await fetch(`/api/treasury/accounts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), note: editNote || null }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      onChange(rows.map((r) => (r.id === id ? (j.row as TreasuryAccountRow) : r)));
      setEditingId(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(r: TreasuryAccountRow) {
    setError(null);
    try {
      const res = await fetch(`/api/treasury/accounts/${r.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !r.active }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      onChange(rows.map((x) => (x.id === r.id ? (j.row as TreasuryAccountRow) : x)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function performDelete(id: number) {
    setError(null);
    await del.doDelete(id, async () => {
      const res = await fetch(`/api/treasury/accounts/${id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Lỗi xoá');
      if (j.softDeleted) {
        // D99·D100c · có transfer ref ⇒ server soft delete · reflect active=false.
        onChange(rows.map((r) => (r.id === id ? { ...r, active: false } : r)));
      } else {
        onChange(rows.filter((r) => r.id !== id));
      }
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }

  return (
    <div className="th-ledger">
      <div className="th-ledger-head">
        <div className="th-ledger-summary">
          <span className="th-ledger-summary-count">{rows.length} nơi giữ</span>
        </div>
        {canWrite && !adding && (
          <button
            type="button"
            className="th-btn-mini th-btn-primary"
            onClick={openAddRow}
            title="Thêm nơi giữ tiền (D41 · danh sách MỞ)"
          >
            + Thêm nơi giữ
          </button>
        )}
        {!canWrite && (
          <span className="text-xs muted" title="D40 · FOUNDER+ mới thêm được nơi giữ">
            Chỉ FOUNDER+ (D40)
          </span>
        )}
      </div>

      {error && !adding && editingId == null && (
        <div className="text-xs text-data-neg" style={{ padding: '4px 8px' }}>{error}</div>
      )}

      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 180 }}>Loại (D41 · MỞ)</th>
              <th>Tên nơi giữ</th>
              <th style={{ width: 80 }}>Trạng thái</th>
              <th>Ghi chú</th>
              <th style={{ width: 160 }}></th>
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
                  <select
                    ref={firstRef as React.RefObject<HTMLSelectElement>}
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy}
                  >
                    {KIND_SUGGEST.map((k) => (
                      <option key={k.value} value={k.value}>{k.label}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="lp-input w-full"
                    placeholder="VD: Payoneer Châu · Binance USDT #1"
                    maxLength={120}
                    disabled={busy}
                  />
                </td>
                <td>—</td>
                <LedgerNoteAndActionsCells
                  note={note}
                  onNoteChange={setNote}
                  onSubmit={submitAddRow}
                  onCancel={cancelAddRow}
                  busy={busy}
                />
              </LedgerRowInputTr>
            )}

            {rows.length === 0 && !adding && (
              <tr>
                <td colSpan={5} className="th-ledger-empty">
                  Chưa có nơi giữ nào. FOUNDER+ mở nút <b>+ Thêm nơi giữ</b> ở trên.
                </td>
              </tr>
            )}

            {rows.map((r) => {
              const isConfirming = del.confirmingId === r.id;
              const isDeleting = del.deletingId === r.id;
              const isEditing = editingId === r.id;
              if (isConfirming) {
                return (
                  <tr key={r.id} className="th-ledger-confirm-row">
                    <td colSpan={5}>
                      <div className="th-ledger-confirm-inner">
                        <span className="th-ledger-confirm-msg">
                          Xoá nơi giữ này? ({kindLabel(r.kind)} · {r.name}) — có TreasuryTransfer ref ⇒ tự chuyển thành TẮT (soft).
                        </span>
                        <div className="th-ledger-actions">
                          <button type="button" className="th-btn-mini th-btn-danger" onClick={() => performDelete(r.id)} disabled={isDeleting}>
                            {isDeleting ? '…' : 'Xoá'}
                          </button>
                          <button type="button" className="th-btn-mini" onClick={del.cancel} disabled={isDeleting}>
                            Huỷ
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              }
              if (isEditing) {
                return (
                  <tr key={r.id}>
                    <td>{kindLabel(r.kind)}</td>
                    <td>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="lp-input w-full"
                        maxLength={120}
                        disabled={busy}
                      />
                    </td>
                    <td>{r.active ? 'Đang bật' : 'TẮT'}</td>
                    <td>
                      <input
                        type="text"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        className="lp-input w-full"
                        disabled={busy}
                      />
                    </td>
                    <td>
                      <div className="th-ledger-actions">
                        <button type="button" className="th-btn-mini th-btn-primary" onClick={() => saveEdit(r.id)} disabled={busy}>
                          {busy ? '…' : 'Lưu'}
                        </button>
                        <button type="button" className="th-btn-mini" onClick={cancelEdit} disabled={busy}>
                          Huỷ
                        </button>
                      </div>
                      {error && <div className="text-xs text-data-neg" style={{ marginTop: 4 }}>{error}</div>}
                    </td>
                  </tr>
                );
              }
              return (
                <tr key={r.id} style={{ opacity: r.active ? 1 : 0.5 }}>
                  <td>{kindLabel(r.kind)}</td>
                  <td>{r.name}</td>
                  <td>{r.active ? <span className="text-secondary">Đang bật</span> : <span className="text-data-neg">TẮT</span>}</td>
                  <td>{r.note || ''}</td>
                  <td>
                    {canWrite && (
                      <div className="th-ledger-actions">
                        <button type="button" className="th-btn-mini" onClick={() => beginEdit(r)}>Sửa</button>
                        <button type="button" className="th-btn-mini" onClick={() => toggleActive(r)}>
                          {r.active ? 'Tắt' : 'Bật'}
                        </button>
                        <button type="button" className="th-btn-mini th-btn-danger" onClick={() => del.askDelete(r.id)}>Xoá</button>
                      </div>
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
