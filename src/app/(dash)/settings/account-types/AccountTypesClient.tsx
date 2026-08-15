'use client';

// K3a-v2 · V-FIX-1 — client màn Loại TK (Taxonomy kind='ACCOUNT_TYPE') · FOUNDER+.
// D90: DANH SÁCH MỞ · điều phân biệt là TRÁCH NHIỆM THANH TOÁN, không phải cách giữ tiền.
// Khuôn theo /settings/currencies/CurrenciesClient (đừng viết kiểu thứ hai — MASTER V-FIX-1).

import { useState } from 'react';

type Row = {
  id: number;
  workspaceId: number | null;
  kind: string;
  value: string;
  parentValue: string | null;
  order: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

const KIND = 'ACCOUNT_TYPE';

export default function AccountTypesClient({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState<Row[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ value: '', order: 100, global: true });

  async function refresh() {
    const res = await fetch(`/api/admin/taxonomy?kind=${KIND}`);
    const j = await res.json();
    if (j.ok) setRows(j.rows);
  }

  async function create() {
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/admin/taxonomy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: KIND, ...draft }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'create failed'); return; }
      setDraft({ value: '', order: 100, global: true });
      await refresh();
    } finally { setBusy(false); }
  }

  async function toggleActive(row: Row) {
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/admin/taxonomy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, active: !row.active }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'update failed'); return; }
      await refresh();
    } finally { setBusy(false); }
  }

  async function remove(row: Row) {
    if (!confirm(`Xoá loại TK "${row.value}"?\n(Nếu có topup đang dùng ⇒ tự soft-delete active=false)`)) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/admin/taxonomy?id=${row.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'delete failed'); return; }
      if (j.softDeleted) alert(`Đã soft-delete (active=false) — có ${j.referencedBy} topup tham chiếu.`);
      await refresh();
    } finally { setBusy(false); }
  }

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Loại tài khoản · Account Types</h1>
      <p className="text-sm text-secondary mb-2">
        DANH SÁCH MỞ (D90) · điều phân biệt là <b>TRÁCH NHIỆM THANH TOÁN</b> (không phải cách giữ tiền):
      </p>
      <ul className="text-xs text-secondary mb-6 pl-4 list-disc">
        <li><code>Ngưỡng</code> (automatic payments): trả theo Total Pay · Bonus không phải trả (D31b)</li>
        <li><code>Invoice</code>: Agency cấp/xuất hoá đơn</li>
        <li><code>Thường</code> · <code>MCC Google</code>: phải thanh toán ĐẦY ĐỦ tất cả</li>
      </ul>

      {error && (
        <div className="mb-4 rounded border border-status-bad-line bg-status-bad-bg p-3 text-sm text-data-neg">
          {error}
        </div>
      )}

      <section className="mb-8 rounded-lg border border-decorative p-4">
        <h2 className="text-lg font-semibold mb-3">+ Thêm loại TK</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="flex flex-col text-sm md:col-span-2">
            <span className="mb-1 text-secondary">Tên loại *</span>
            <input
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              placeholder="VD: Thẻ tín dụng · Prepaid · …"
              className="rounded border border-decorative bg-surface-panel px-2 py-1"
            />
          </label>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-secondary">Order (sort)</span>
            <input
              type="number"
              value={draft.order}
              onChange={(e) => setDraft({ ...draft, order: Number(e.target.value) })}
              className="rounded border border-decorative bg-surface-panel px-2 py-1"
            />
          </label>
          <label className="flex items-center text-sm md:col-span-3 gap-2">
            <input
              type="checkbox"
              checked={draft.global}
              onChange={(e) => setDraft({ ...draft, global: e.target.checked })}
            />
            <span>Áp dụng cho <b>tất cả nhóm làm việc</b> (bỏ tick nếu chỉ dùng ở nhóm này)</span>
          </label>
        </div>
        <div className="mt-4">
          <button
            onClick={create}
            disabled={busy || !draft.value}
            className="rounded-md bg-primary text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {busy ? 'Đang lưu…' : 'Thêm loại'}
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Danh sách ({rows.length})</h2>
        <div className="overflow-x-auto rounded-lg border border-decorative">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-raised">
              <tr>
                <th className="px-3 py-2 text-left">Giá trị</th>
                <th className="px-3 py-2 text-left">Phạm vi</th>
                <th className="px-3 py-2 text-right">Order</th>
                <th className="px-3 py-2 text-center">Active</th>
                <th className="px-3 py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.active ? '' : 'opacity-50'}>
                  <td className="px-3 py-2 font-mono">{r.value}</td>
                  <td className="px-3 py-2 text-xs">{r.workspaceId == null ? 'Global' : `WS #${r.workspaceId}`}</td>
                  <td className="px-3 py-2 text-right">{r.order}</td>
                  <td className="px-3 py-2 text-center">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={r.active} onChange={() => toggleActive(r)} disabled={busy} />
                    </label>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      onClick={() => remove(r)}
                      disabled={busy}
                      className="text-xs text-data-neg hover:underline"
                    >
                      Xoá
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
