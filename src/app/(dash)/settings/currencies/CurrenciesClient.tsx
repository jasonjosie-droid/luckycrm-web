'use client';

// K3a-v2 · V1 — client cho màn Currency (D89 · dùng chung toàn hệ · FOUNDER+).
// Thêm/sửa/xoá qua /api/admin/currencies (đã gác server-side FOUNDER+).
// Xoá cột đang có topup tham chiếu = soft-delete (active=false).

import { useState } from 'react';

type Currency = {
  id: number;
  code: string;
  name: string;
  decimals: number;
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
};

export default function CurrenciesClient({ initial }: { initial: Currency[] }) {
  const [rows, setRows] = useState<Currency[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ code: '', name: '', decimals: 2, order: 100 });

  async function refresh() {
    const res = await fetch('/api/admin/currencies');
    const j = await res.json();
    if (j.ok) setRows(j.rows);
  }

  async function create() {
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/admin/currencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'create failed'); return; }
      setDraft({ code: '', name: '', decimals: 2, order: 100 });
      await refresh();
    } finally { setBusy(false); }
  }

  async function toggleActive(row: Currency) {
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/admin/currencies', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, active: !row.active }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'update failed'); return; }
      await refresh();
    } finally { setBusy(false); }
  }

  async function remove(row: Currency) {
    if (!confirm(`Xoá "${row.code} — ${row.name}"?\n(Nếu đang có topup dùng ⇒ tự động soft-delete active=false)`)) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/admin/currencies?id=${row.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'delete failed'); return; }
      if (j.softDeleted) alert(`Đã soft-delete (active=false) — có ${j.referencedBy} topup tham chiếu.`);
      await refresh();
    } finally { setBusy(false); }
  }

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold mb-1">Đơn vị tiền tệ · Currency</h1>
      <p className="text-sm text-secondary mb-6">
        Dùng chung toàn hệ (D89 · ngoại lệ RULE-2 — chiều tham chiếu, không chứa số tiền). Cấm neo 1:1 (D86 · E8).
        Thêm đơn vị mới = nhập một dòng, không sửa code.
      </p>

      {error && (
        <div className="mb-4 rounded border border-status-bad-line bg-status-bad-bg p-3 text-sm text-data-neg">
          {error}
        </div>
      )}

      <section className="mb-8 rounded-lg border border-decorative p-4">
        <h2 className="text-lg font-semibold mb-3">+ Thêm đơn vị</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-secondary">Code *</span>
            <input
              value={draft.code}
              onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })}
              placeholder="VD: HKD"
              className="rounded border border-decorative bg-surface-panel px-2 py-1"
              maxLength={16}
            />
          </label>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-secondary">Tên *</span>
            <input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="VD: Hong Kong Dollar"
              className="rounded border border-decorative bg-surface-panel px-2 py-1"
            />
          </label>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-secondary">Decimals</span>
            <input
              type="number" min={0} max={12}
              value={draft.decimals}
              onChange={(e) => setDraft({ ...draft, decimals: Number(e.target.value) })}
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
        </div>
        <div className="mt-4">
          <button
            onClick={create}
            disabled={busy || !draft.code || !draft.name}
            className="rounded-md bg-primary text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {busy ? 'Đang lưu…' : 'Thêm đơn vị'}
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Danh sách ({rows.length})</h2>
        <div className="overflow-x-auto rounded-lg border border-decorative">
          <table className="min-w-full text-sm">
            <thead className="bg-surface-raised">
              <tr>
                <th className="px-3 py-2 text-left">Code</th>
                <th className="px-3 py-2 text-left">Tên</th>
                <th className="px-3 py-2 text-right">Decimals</th>
                <th className="px-3 py-2 text-right">Order</th>
                <th className="px-3 py-2 text-center">Active</th>
                <th className="px-3 py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.active ? '' : 'opacity-50'}>
                  <td className="px-3 py-2 font-mono">{r.code}</td>
                  <td className="px-3 py-2">{r.name}</td>
                  <td className="px-3 py-2 text-right">{r.decimals}</td>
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
