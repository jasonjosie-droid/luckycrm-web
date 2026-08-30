'use client';

// K7a-v2 · V5 — Panel Currency trong /settings/catalog (D89 · dùng chung toàn hệ · FOUNDER+).
// Baseline K3a-v2 (V1 client): giữ bảng RIÊNG (Currency có `decimals`/`code`, không thuộc Taxonomy).
// Refactor: hộp xác nhận + banner INLINE trong trang (thay `confirm()`/`alert()`) — V5 · tinh thần D92b.

import { useEffect, useState } from 'react';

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

type Props = { initial: Currency[] };

export default function CurrenciesPanel({ initial }: Props) {
  const [rows, setRows] = useState<Currency[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [draft, setDraft] = useState({ code: '', name: '', decimals: 2, order: 100 });
  const [confirmRowId, setConfirmRowId] = useState<number | null>(null);

  // Nếu initial rỗng khi mount (VD server load trước rồi tab bật sau), tự refresh.
  useEffect(() => {
    if (initial.length === 0) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    const res = await fetch('/api/admin/currencies', { cache: 'no-store' });
    const j = await res.json();
    if (j.ok) setRows(j.rows);
  }

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/currencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error || 'create failed');
        return;
      }
      setDraft({ code: '', name: '', decimals: 2, order: 100 });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(row: Currency) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/currencies', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, active: !row.active }),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error || 'update failed');
        return;
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove(row: Currency) {
    setBusy(true);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/currencies?id=${row.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error || 'delete failed');
        return;
      }
      if (j.softDeleted) {
        setBanner(`Đã tắt "${row.code}" (soft-delete). ${j.referencedBy} topup đang tham chiếu.`);
      } else if (j.hardDeleted) {
        setBanner(`Đã xoá "${row.code}" (không có tham chiếu).`);
      }
      setConfirmRowId(null);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Đơn vị tiền tệ · Currency</h2>
        <p className="text-sm text-secondary mt-1">
          Dùng chung toàn hệ (D89 · ngoại lệ RULE-2 — bảng chiều tham chiếu, không chứa số tiền). Cấm neo 1:1 (D86 · E8).
          Thêm đơn vị mới = nhập một dòng, không sửa code.
        </p>
      </div>

      {error && (
        <div className="mb-3 rounded border border-status-bad-line bg-status-bad-bg p-3 text-sm text-data-neg">{error}</div>
      )}
      {banner && (
        <div className="mb-3 rounded border border-status-good-line bg-status-good-bg p-3 text-sm text-status-good-fg flex items-start gap-2">
          <span className="flex-1">{banner}</span>
          <button onClick={() => setBanner(null)} className="text-xs underline">
            Đóng
          </button>
        </div>
      )}

      <section className="mb-6 rounded-lg border border-decorative p-4">
        <h3 className="text-sm font-semibold mb-3">+ Thêm đơn vị</h3>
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
              type="number"
              min={0}
              max={12}
              value={draft.decimals}
              onChange={(e) => setDraft({ ...draft, decimals: Number(e.target.value) })}
              className="rounded border border-decorative bg-surface-panel px-2 py-1"
            />
          </label>
          <label className="flex flex-col text-sm">
            <span className="mb-1 text-secondary">Order</span>
            <input
              type="number"
              value={draft.order}
              onChange={(e) => setDraft({ ...draft, order: Number(e.target.value) })}
              className="rounded border border-decorative bg-surface-panel px-2 py-1"
            />
          </label>
        </div>
        <div className="mt-3">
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
        <h3 className="text-sm font-semibold mb-2">Danh sách ({rows.length})</h3>
        <div className="overflow-x-auto rounded-lg border border-decorative">
          <table className="lp-table min-w-full text-sm">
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
                    <input type="checkbox" className="lp-checkbox" checked={r.active} onChange={() => toggleActive(r)} disabled={busy} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    {confirmRowId === r.id ? (
                      <span className="inline-flex items-center gap-2 text-xs">
                        <span>Chắc chắn?</span>
                        <button
                          onClick={() => confirmRemove(r)}
                          disabled={busy}
                          className="rounded bg-data-neg text-white px-2 py-1"
                        >
                          Xoá
                        </button>
                        <button
                          onClick={() => setConfirmRowId(null)}
                          disabled={busy}
                          className="rounded border border-decorative px-2 py-1"
                        >
                          Huỷ
                        </button>
                      </span>
                    ) : (
                      <button
                        onClick={() => setConfirmRowId(r.id)}
                        disabled={busy}
                        className="text-xs text-data-neg hover:underline"
                      >
                        Xoá
                      </button>
                    )}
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
