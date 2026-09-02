'use client';

import { useMemo, useState } from 'react';
import { Icon } from '@/components/shell/icons';

// v1.0.113 — Raw payload viewer for the extRaw JSONB column.
// Purpose: debug field mismatches + expose fields ext sent that aren't
// promoted to typed columns yet.

export default function RawPayloadCard({
  extRaw,
  extRawVersion,
  extRawAt,
}: {
  extRaw: unknown;
  extRawVersion: string | null;
  extRawAt: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');

  const entries = useMemo(() => {
    if (!extRaw || typeof extRaw !== 'object') return [];
    const obj = extRaw as Record<string, unknown>;
    const out: Array<{ key: string; value: unknown; type: string }> = [];
    for (const [k, v] of Object.entries(obj)) {
      let type: string = typeof v;
      if (v === null) type = 'null';
      else if (Array.isArray(v)) type = `array[${v.length}]`;
      else if (v instanceof Date) type = 'date';
      out.push({ key: k, value: v, type });
    }
    return out.sort((a, b) => a.key.localeCompare(b.key));
  }, [extRaw]);

  const filtered = useMemo(() => {
    if (!filter) return entries;
    const q = filter.toLowerCase();
    return entries.filter((e) => e.key.toLowerCase().includes(q));
  }, [entries, filter]);

  if (!extRaw) {
    return (
      <div className="card p-4 mt-6">
        <div className="font-semibold mb-1">Ext raw payload</div>
        <div className="muted text-sm">Chưa có raw payload — ext version cũ chưa gửi extRaw. Reload ext v1.0.113+ và chờ sync tiếp.</div>
      </div>
    );
  }

  return (
    <div className="card mt-6 overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-5 py-3 flex items-center justify-between"
        style={{ borderBottom: open ? '1px solid var(--border-decorative)' : undefined, background: 'transparent', border: 0, cursor: 'pointer' }}
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold">Ext raw payload</span>
          <span className="text-xs muted">{entries.length} field</span>
          {extRawVersion && <span className="text-xs font-mono muted">v {extRawVersion}</span>}
          {extRawAt && <span className="text-xs muted">· sync {new Date(extRawAt).toLocaleString('vi-VN')}</span>}
        </div>
        <span className="text-xs muted inline-flex"><Icon name={open ? 'expand_more' : 'chevron_right'} size={11} /></span>
      </button>
      {open && (
        <div className="p-4">
          <div className="text-xs muted mb-2">
            Đây là data thô từ extension (account-store row) — dùng debug field mismatch. Field mới ext thêm sẽ xuất hiện ở đây trước khi được promote thành typed column.
          </div>
          <input
            className="lp-input w-full mb-3"
            placeholder="Lọc theo tên field…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <table className="lp-table">
            <thead>
              <tr>
                <th style={{ width: '30%' }}>Field</th>
                <th style={{ width: '15%' }}>Type</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e) => (
                <tr key={e.key}>
                  <td className="font-mono text-xs">{e.key}</td>
                  <td className="font-mono text-xs muted">{e.type}</td>
                  <td>
                    <ValueCell value={e.value} />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={3} className="text-center muted text-xs py-4">Không có field khớp filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ValueCell({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="muted">—</span>;
  if (typeof value === 'string') return <span className="text-xs">{value.length > 200 ? value.slice(0, 200) + '…' : value}</span>;
  if (typeof value === 'number' || typeof value === 'boolean') return <span className="text-xs font-mono">{String(value)}</span>;
  if (Array.isArray(value)) {
    return <details><summary className="cursor-pointer text-xs muted">Array({value.length})</summary><pre className="text-xs" style={{ overflow: 'auto', maxHeight: 240, background: 'var(--surface)', padding: 8, borderRadius: 4, marginTop: 4 }}>{JSON.stringify(value, null, 2)}</pre></details>;
  }
  if (typeof value === 'object') {
    return <details><summary className="cursor-pointer text-xs muted">Object</summary><pre className="text-xs" style={{ overflow: 'auto', maxHeight: 240, background: 'var(--surface)', padding: 8, borderRadius: 4, marginTop: 4 }}>{JSON.stringify(value, null, 2)}</pre></details>;
  }
  return <span className="text-xs">{String(value)}</span>;
}
