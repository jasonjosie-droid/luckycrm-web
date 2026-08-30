'use client';

// K7a-v2 · V5 + HOTFIX-1 — Panel edit chung cho một `kind` (± `parentValue`).
//
// Gọi `/api/admin/taxonomy` (đã cưỡng chế toàn vẹn ở V4 · D99 vế 1 · D100c).
// Hộp xác nhận xoá = inline trong trang (không dùng `confirm()` — tinh thần D92b).
//
// HOTFIX-1 (D99 vế 3 · luật 11 lần thứ tư):
//  - Cột `Order` (thô) bỏ đi — thay bằng cột **STT** hiện vị trí 1..n, gõ số + Enter ⇒ move.
//    Logic order thuần ở `@/lib/taxonomy/order-math.mjs` (`computeOrderForPosition`).
//  - Nút **Sửa** mở nhánh đổi tên inline ⇒ `PATCH { id, value }`; server đã có cascade cha→con
//    (`decideRenameValue`), banner hiện `childrenUpdated` từ response.
//  - `parentValue` CỐ Ý KHÔNG cho sửa (H4): chuyển nhánh = xoá + tạo lại; guard `(j)` đảo chiều
//    khoá điều này.

import { useEffect, useMemo, useState } from 'react';
import { computeOrderForPosition } from '@/lib/taxonomy/order-math.mjs';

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
  const [draft, setDraft] = useState({ value: '', global: allowGlobalDefault });
  const [confirmRowId, setConfirmRowId] = useState<number | null>(null);
  // HOTFIX-1: inline rename state — id đang sửa + text draft.
  const [renameRowId, setRenameRowId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  // HOTFIX-1: STT input state — mỗi row có ô số riêng, gõ + Enter ⇒ move.
  const [sttDraft, setSttDraft] = useState<Record<number, string>>({});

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
    setDraft({ value: '', global: allowGlobalDefault });
    setConfirmRowId(null);
    setRenameRowId(null);
    setRenameDraft('');
    setSttDraft({});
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
          // order tự tính = max(filtered.order) + 10 (nếu rỗng ⇒ 100).
          order: filtered.length > 0 ? Math.max(...filtered.map((r) => r.order)) + 10 : 100,
          global: draft.global,
        }),
      });
      const j = await res.json();
      if (!j.ok) {
        setError(j.hint ? `${j.error} — ${j.hint}` : j.error || 'create failed');
        return;
      }
      setDraft({ value: '', global: allowGlobalDefault });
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

  async function saveRename(row: Row) {
    const newValue = renameDraft.trim();
    if (!newValue || newValue === row.value) {
      setRenameRowId(null);
      setRenameDraft('');
      return;
    }
    setBusy(true);
    setError(null);
    setBanner(null);
    try {
      const res = await fetch('/api/admin/taxonomy', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: row.id, value: newValue }),
      });
      const j = await res.json();
      if (!j.ok) {
        // Hiển thị thông điệp server nguyên văn — CẤM nuốt lỗi (H3).
        const msg = j.hint ? `${j.error} — ${j.hint}` : j.error || 'rename failed';
        setError(j.referencedBy != null ? `${msg}` : msg);
        return;
      }
      // Cascade cha → con: banner nói rõ số con đã cập nhật.
      if (j.cascaded && typeof j.childrenUpdated === 'number' && j.childrenUpdated > 0) {
        setBanner(`Đã đổi tên "${row.value}" → "${newValue}" và cập nhật ${j.childrenUpdated} mục con thuộc kind con.`);
      } else {
        setBanner(`Đã đổi tên "${row.value}" → "${newValue}".`);
      }
      setRenameRowId(null);
      setRenameDraft('');
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function commitStt(row: Row, rawInput: string) {
    const targetPos = Number(rawInput);
    if (!Number.isFinite(targetPos)) {
      setSttDraft({ ...sttDraft, [row.id]: '' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const computation = computeOrderForPosition(filtered, row.id, targetPos);
      if (computation.mode === 'single') {
        const res = await fetch('/api/admin/taxonomy', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: computation.id, order: computation.order }),
        });
        const j = await res.json();
        if (!j.ok) {
          setError(j.hint ? `${j.error} — ${j.hint}` : j.error || 'reorder failed');
          return;
        }
      } else {
        // Hết khoảng ⇒ renumber cả nhóm theo bước 10 (nhiều PATCH tuần tự).
        for (const u of computation.updates) {
          const res = await fetch('/api/admin/taxonomy', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: u.id, order: u.order }),
          });
          const j = await res.json();
          if (!j.ok) {
            setError(j.hint ? `${j.error} — ${j.hint}` : j.error || 'renumber failed');
            return;
          }
        }
        setBanner(`Hết khoảng chèn — đã đánh lại số ${computation.updates.length} mục theo bước 10.`);
      }
      // clear ô STT của row vừa dời — refresh sẽ hiện vị trí mới
      const next = { ...sttDraft };
      delete next[row.id];
      setSttDraft(next);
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
        <div className="mb-3 rounded border border-status-bad-line bg-status-bad-bg p-3 text-sm text-data-neg flex items-start gap-2">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="text-xs underline">Đóng</button>
        </div>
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
          <label className="flex items-center gap-2 text-sm md:col-span-3">
            <input
              type="checkbox"
              className="lp-checkbox"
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
          <span className="ml-3 text-xs text-secondary">Mục mới xuất hiện ở cuối danh sách; dùng cột STT để dời.</span>
        </div>
      </section>

      <section>
        <h3 className="text-sm font-semibold mb-2">Danh sách ({filtered.length})</h3>
        {loading ? (
          <div className="text-sm text-secondary py-4">Đang tải…</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-decorative">
            <table className="lp-table min-w-full text-sm">
              <thead className="bg-surface-raised">
                <tr>
                  <th className="px-3 py-2 text-center" style={{ width: 64 }}>STT</th>
                  <th className="px-3 py-2 text-left">Giá trị</th>
                  <th className="px-3 py-2 text-left">Phạm vi</th>
                  <th className="px-3 py-2 text-center">Active</th>
                  <th className="px-3 py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, idx) => {
                  const position = idx + 1;
                  const sttValue = sttDraft[r.id] ?? String(position);
                  return (
                    <tr key={r.id} className={r.active ? '' : 'opacity-50'}>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="number"
                          min={1}
                          max={filtered.length}
                          value={sttValue}
                          onChange={(e) => setSttDraft({ ...sttDraft, [r.id]: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitStt(r, sttValue);
                            if (e.key === 'Escape') setSttDraft({ ...sttDraft, [r.id]: String(position) });
                          }}
                          onBlur={() => {
                            if (sttValue !== String(position)) commitStt(r, sttValue);
                          }}
                          disabled={busy}
                          className="w-14 rounded border border-decorative bg-surface-panel px-1 py-0.5 text-center"
                          title="Gõ vị trí đích + Enter"
                        />
                      </td>
                      <td className="px-3 py-2 font-mono">
                        {renameRowId === r.id ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveRename(r);
                              if (e.key === 'Escape') { setRenameRowId(null); setRenameDraft(''); }
                            }}
                            onBlur={() => saveRename(r)}
                            disabled={busy}
                            className="rounded border border-decorative bg-surface-panel px-2 py-0.5 font-mono w-full"
                            maxLength={200}
                          />
                        ) : (
                          <span>{r.value}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {r.workspaceId == null ? 'Global' : `WS #${r.workspaceId}`}
                      </td>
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
                          <span className="inline-flex items-center gap-2 text-xs">
                            <button
                              onClick={() => {
                                setRenameRowId(r.id);
                                setRenameDraft(r.value);
                              }}
                              disabled={busy || renameRowId === r.id}
                              className="text-primary hover:underline"
                              title="Sửa tên (cascade cha→con tự động nếu có)"
                            >
                              Sửa
                            </button>
                            <button
                              onClick={() => setConfirmRowId(r.id)}
                              disabled={busy}
                              className="text-data-neg hover:underline"
                            >
                              Xoá
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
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
