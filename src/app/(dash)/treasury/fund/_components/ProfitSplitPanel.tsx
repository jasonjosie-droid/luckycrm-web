'use client';

// K4 · FUND v2 · M10 · ProfitSplit UI (D38 · D72 · D114f).
//
// Chia lãi THÁNG × NGƯỜI (D38). Tick "chuyển thành vốn góp" từng lần (D72).
//   - Có tick ⇒ phần lãi TÍNH VÀO Quỹ Giữ theo công thức SUY RA:
//     Quỹ Giữ(X) = Σ FundContribution(X) + Σ ProfitSplit(X, toCapital=true)
//     (D114f · MASTER chọn suy ra thay vì tự đẻ dòng FundContribution — LUẬT MẸ)
//   - Bỏ tick ⇒ Quỹ Giữ GIẢM ĐÚNG khoản đó (đối chứng test hành vi).
//
// Quyền tạo/sửa: FOUNDER+ (server kiểm) — panel này CHỈ hiện khi canManageContrib.
// Ô người nhận nạp từ FOUNDER+ workspace hiện tại (props · server đã kiểm).

import { useMemo, useState } from 'react';

export type FounderOption = { id: number; name: string; email: string };

export type ProfitSplitRow = {
  id: number;
  workspaceId: number;
  month: string;              // YYYY-MM
  contributorUserId: number;
  amount: string;             // Decimal serialized (VNĐ)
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
  const [showForm, setShowForm] = useState(false);
  const [month, setMonth] = useState(thisMonthKey());
  const [contributorUserId, setContributorUserId] = useState('');
  const [amount, setAmount] = useState('0');
  const [toCapital, setToCapital] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const namesByUid = useMemo(() => {
    const map = new Map<number, string>();
    for (const f of founders) map.set(f.id, f.name);
    return map;
  }, [founders]);

  function updateRows(next: ProfitSplitRow[]) {
    setRows(next);
    onRowsChange?.(next);
  }

  async function submit() {
    setError(null);
    const uid = Number(contributorUserId);
    const amt = Number(amount);
    if (!/^\d{4}-\d{2}$/.test(month)) return setError('Tháng phải dạng YYYY-MM');
    if (!Number.isFinite(uid) || uid <= 0) return setError('Chọn người nhận');
    if (!(amt > 0)) return setError('Số tiền phải > 0');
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
      setShowForm(false);
      setAmount('0');
      setNote('');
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

  async function removeRow(row: ProfitSplitRow) {
    if (!canManage) return;
    if (!confirm(`Xoá lần chia lãi tháng ${row.month} · ${fmtVnd(row.amount)} ?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/treasury/profit-split/${row.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      updateRows(rows.filter((r) => r.id !== row.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="th-panel">
      <div className="th-panel-title">
        <span>
          Chia Lãi Tháng × Người <span className="th-panel-subtitle">Profit split ledger · D38 · D72</span>
        </span>
        {canManage && (
          <div className="th-panel-actions">
            <button className="th-btn-mini th-btn-primary" onClick={() => setShowForm((v) => !v)}>
              {showForm ? 'Huỷ' : '+ Chia lãi'}
            </button>
          </div>
        )}
      </div>

      {showForm && canManage && (
        <div className="p-3 border-b" style={{ borderColor: 'var(--border, #e5e7eb)' }}>
          <div className="grid grid-cols-2 gap-3 mb-2">
            <div>
              <label className="text-xs muted block mb-1">Tháng * (YYYY-MM)</label>
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="lp-input w-full" />
            </div>
            <div>
              <label className="text-xs muted block mb-1">Người nhận * (FOUNDER+)</label>
              <select value={contributorUserId} onChange={(e) => setContributorUserId(e.target.value)} className="lp-input w-full">
                <option value="">— Chọn người —</option>
                {founders.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs muted block mb-1">Số tiền (VNĐ) *</label>
              <input type="number" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="lp-input w-full" />
            </div>
            <div className="flex items-end">
              <label className="text-sm flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={toCapital} onChange={(e) => setToCapital(e.target.checked)} />
                <span>Chuyển thành vốn góp (D72)</span>
              </label>
            </div>
            <div className="col-span-2">
              <label className="text-xs muted block mb-1">Ghi chú</label>
              <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="lp-input w-full" />
            </div>
          </div>
          {error && <div className="text-xs mb-2" style={{ color: 'var(--status-bad-fg, #842029)' }}>{error}</div>}
          <div className="flex justify-end gap-2">
            <button className="lp-btn" onClick={() => setShowForm(false)} disabled={busy}>Huỷ</button>
            <button className="lp-btn lp-btn-primary" onClick={submit} disabled={busy}>
              {busy ? '…' : 'Lưu'}
            </button>
          </div>
        </div>
      )}

      <div className="th-plain-table-wrap" style={{ maxHeight: 320, overflow: 'auto' }}>
        <table className="th-plain-table" style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%' }}>
          <thead>
            <tr>
              <th style={{ minWidth: 90 }}>Tháng</th>
              <th style={{ minWidth: 140 }}>Người nhận</th>
              <th style={{ minWidth: 130, textAlign: 'right' }}>Số tiền (VNĐ)</th>
              <th style={{ minWidth: 150 }}>Chuyển vốn góp?</th>
              <th style={{ minWidth: 140 }}>Ghi chú</th>
              {canManage && <th style={{ minWidth: 60 }}></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={canManage ? 6 : 5} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted, #6b7280)' }}>
                  Chưa có lần chia lãi nào.
                </td>
              </tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td>{r.month}</td>
                <td>{namesByUid.get(r.contributorUserId) || `người dùng đã xoá (#${r.contributorUserId})`}</td>
                <td style={{ textAlign: 'right' }}>{fmtVnd(r.amount)}</td>
                <td>
                  <label className="text-sm flex items-center gap-2" style={{ cursor: canManage ? 'pointer' : 'default' }}>
                    <input type="checkbox" checked={r.toCapital} onChange={() => toggleCapital(r)} disabled={!canManage || busy} />
                    <span>{r.toCapital ? 'Vốn góp' : 'Chia về túi'}</span>
                  </label>
                </td>
                <td>{r.note || ''}</td>
                {canManage && (
                  <td>
                    <button className="th-btn-mini" onClick={() => removeRow(r)} disabled={busy}>Xoá</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
