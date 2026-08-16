'use client';

// K7a-v2 · V5 — Panel edit chung cho một `kind` (± `parentValue`).
//
// Gọi `/api/admin/taxonomy` (đã cưỡng chế toàn vẹn ở V4 · D99 vế 1 · D100c).
// Hộp xác nhận xoá = inline trong trang (không dùng `confirm()` — tinh thần D92b).
// Kết quả soft-delete hiện thành banner nói rõ *bao nhiêu bản ghi liên quan* (V5).

import { useEffect, useMemo, useState } from 'react';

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

type Props = {
  kind: string;
  parentValue?: string | null;
  title: string;
  subtitle?: React.ReactNode;
  warningNote?: string;
  allowGlobalDefault?: boolean; // mặc định của toggle "Áp dụng mọi nhóm" cho form thêm mới
};

export default function KindPanel({ kind, parentValue = null, title, subtitle, warningNote, allowGlobalDefault = true }: Props) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [draft, setDraft] = useState({ value: '', order: 100, global: allowGlobalDefault });
  const [confirmRowId, setConfirmRowId] = useState<number | null>(null);

  const filtered = useMemo(
    () => rows.filter((r) => (parentValue == null ? r.parentValue == null : r.parentValue === parentValue)),
    [rows, parentValue],
  );

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/taxonomy?kind=${encodeURIComponent(kind)}`, { cache: 'no-store' });
      const j = await res.json();
      if (j.ok) setRows(j.rows);
      else setError(j.error || 'load failed');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // reset draft/global toggle default khi đổi kind/parentValue
    setDraft({ value: '', order: 100, global: allowGlobalDefault });
    setConfirmRowId(null);
    setBanner(null);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, parentValue]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/taxonomy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind,
          value: draft.value,
          parentValue,
          order: draft.order,
          global: draft.global,
        }),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.hint ? `${j.error} — ${j.hint}` : j.error || 'create failed');
        return;
      }
      setDraft({ value: '', order: 100, global: allowGlobalDefault });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(row: Row) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/taxonomy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, active: !row.active }),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.hint ? `${j.error} — ${j.hint}` : j.error || 'update failed');
        return;
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove(row: Row) {
    setBusy(true);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch(`/api/admin/taxonomy?id=${row.id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) {
        setError(j.error || 'delete failed');
        return;
      }
      if (j.softDeleted) {
        const parts: string[] = [`Đã tắt "${row.value}" (soft-delete: active=false).`];
        if (j.referencedBy > 0) parts.push(`${j.referencedBy} bản ghi ngoài đang tham chiếu.`);
        if (j.childCount > 0) parts.push(`${j.childCount} dòng con thuộc kind con vẫn còn.`);
        setBanner(parts.join(' '));
      } else if (j.hardDeleted) {
        setBanner(`Đã xoá "${row.value}" (không có tham chiếu).`);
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
        <h2 className="text-lg font-semibold">{title}</h2>
        {subtitle && <div className="text-sm text-secondary mt-1">{subtitle}</div>}
        {warningNote && (
          <div className="mt-2 rounded border border-status-warn-line bg-status-warn-bg px-3 py-2 text-xs text-status-warn-fg">
            {warningNote}
          </div>
        )}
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
        <h3 className="text-sm font-semibold mb-3">+ Thêm giá trị</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="flex flex-col text-sm md:col-span-2">
            <span className="mb-1 text-secondary">Giá trị *</span>
            <input
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              placeholder="Nhập tên hạng mục…"
              className="rounded border border-decorative bg-surface-panel px-2 py-1"
              maxLength={200}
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
          <label className="flex items-center gap-2 text-sm md:col-span-3">
            <input
              type="checkbox"
              checked={draft.global}
              onChange={(e) => setDraft({ ...draft, global: e.target.checked })}
            />
            <span>Áp dụng cho <b>tất cả nhóm làm việc</b> (bỏ tick nếu chỉ cho nhóm hiện tại)</span>
          </label>
        </div>
        <div className="mt-3">
          <button
            onClick={create}
            disabled={busy || !draft.value.trim()}
            className="rounded-md bg-primary text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
          >
            {busy ? 'Đang lưu…' : 'Thêm'}
          </button>
        </div>
      </section>

      <section>
        <h3 className="text-sm font-semibold mb-2">Danh sách ({filtered.length})</h3>
        {loading ? (
          <div className="text-sm text-secondary py-4">Đang tải…</div>
        ) : (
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
                {filtered.map((r) => (
                  <tr key={r.id} className={r.active ? '' : 'opacity-50'}>
                    <td className="px-3 py-2 font-mono">{r.value}</td>
                    <td className="px-3 py-2 text-xs">
                      {r.workspaceId == null ? 'Global' : `WS #${r.workspaceId}`}
                    </td>
                    <td className="px-3 py-2 text-right">{r.order}</td>
                    <td className="px-3 py-2 text-center">
                      <input type="checkbox" checked={r.active} onChange={() => toggleActive(r)} disabled={busy} />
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
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-secondary text-xs">
                      Chưa có giá trị nào. Dùng form phía trên để thêm.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
