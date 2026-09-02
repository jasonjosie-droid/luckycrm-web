'use client';

// K3c-ACT-UI (2026-08-29 · D297·D301·D294·D238) — bảng nhật ký hoạt động
// realtime với filter Staff × date range. SSE reuse Lối α qua useEventStream.
// Backfill qua /api/management/activity (permKey gate cùng shape).
//
// D294 vế 5 (thoáng · focus-supporting) — bảng đọc dễ, ít nhiễu; empty state
// nhãn trung tính "Không có sự kiện" · CẤM suy "không làm việc" (D238 khuôn).
// Date-coerce serverTime từ ISO string (server serialize · feedback_unstable_
// cache HARD).

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEventStream, type StreamEvent } from '@/components/useEventStream';
import { fmtDateTime } from '@/lib/format';

type ActivityRow = {
  id: number;
  workspaceId: number;
  actorUserId: number | null;
  actorLabel: string;
  source: string;
  type: string;
  targetKind: string | null;
  targetRef: string | null;
  serverTime: string; // ISO
  extTime: string | null;
};

type FetchResponse = {
  events: ActivityRow[];
  limit: number;
  truncated: boolean;
};

type Props = {
  initialStaffFilter?: string;
  initialFromFilter?: string;
  initialToFilter?: string;
};

export default function ActivityLogView({
  initialStaffFilter = '',
  initialFromFilter = '',
  initialToFilter = '',
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staffFilter, setStaffFilter] = useState(initialStaffFilter);
  const [fromFilter, setFromFilter] = useState(initialFromFilter);
  const [toFilter, setToFilter] = useState(initialToFilter);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (staffFilter) qs.set('staff', staffFilter);
      if (fromFilter) qs.set('from', fromFilter);
      if (toFilter) qs.set('to', toFilter);
      const res = await fetch(`/api/management/activity?${qs.toString()}`, { cache: 'no-store' });
      if (!res.ok) {
        setError(`HTTP ${res.status}`);
        setRows([]);
        setTruncated(false);
      } else {
        const data = (await res.json()) as FetchResponse;
        setRows(data.events ?? []);
        setTruncated(!!data.truncated);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unknown');
    } finally {
      setLoading(false);
    }
  }, [staffFilter, fromFilter, toFilter]);

  useEffect(() => {
    load();
  }, [load]);

  // Realtime SSE — Lối α reuse /api/events/stream. Prepend new activity events
  // matching current filters (client-side dedupe by id).
  useEventStream(
    useCallback((ev: StreamEvent) => {
      if (ev.type !== 'activity') return;
      // Filter check (server already filtered by wsId + permKey; client applies staff filter).
      if (staffFilter && String(ev.activity.actorUserId ?? '') !== staffFilter) return;
      // Skip if outside from/to window (best-effort — server backfill authoritative).
      if (fromFilter && ev.activity.serverTime < fromFilter) return;
      if (toFilter && ev.activity.serverTime > toFilter) return;
      setRows((prev) => {
        if (prev.some((r) => r.id === ev.activity.id)) return prev;
        const next: ActivityRow = {
          id: ev.activity.id,
          workspaceId: ev.workspaceId,
          actorUserId: ev.activity.actorUserId,
          actorLabel: ev.activity.actorUserId != null ? `user#${ev.activity.actorUserId}` : 'system',
          source: ev.activity.source,
          type: ev.activity.kind,
          targetKind: ev.activity.targetKind,
          targetRef: ev.activity.targetRef,
          serverTime: ev.activity.serverTime,
          extTime: null,
        };
        return [next, ...prev].slice(0, 100); // cap client render
      });
    }, [staffFilter, fromFilter, toFilter]),
  );

  const applyFilters = () => {
    const qs = new URLSearchParams(Array.from(searchParams?.entries() ?? []));
    if (staffFilter) qs.set('staff', staffFilter);
    else qs.delete('staff');
    if (fromFilter) qs.set('from', fromFilter);
    else qs.delete('from');
    if (toFilter) qs.set('to', toFilter);
    else qs.delete('to');
    router.replace(`/management?${qs.toString()}`);
    load();
  };

  return (
    <div>
      <div style={filterBarStyle} role="group" aria-label="Bộ lọc nhật ký">
        <label style={labelStyle}>
          Nhân viên (ID)
          <input
            type="text"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value.trim())}
            placeholder="mọi nhân viên"
            style={inputStyle}
          />
        </label>
        <label style={labelStyle}>
          Từ
          <input
            type="datetime-local"
            value={fromFilter}
            onChange={(e) => setFromFilter(e.target.value)}
            style={inputStyle}
          />
        </label>
        <label style={labelStyle}>
          Đến
          <input
            type="datetime-local"
            value={toFilter}
            onChange={(e) => setToFilter(e.target.value)}
            style={inputStyle}
          />
        </label>
        <button type="button" onClick={applyFilters} style={btnStyle}>
          Áp dụng
        </button>
      </div>
      {loading ? (
        <p style={emptyStyle}>Đang tải…</p>
      ) : error ? (
        <p style={{ ...emptyStyle, color: 'var(--status-bad-fg)' }}>Lỗi tải nhật ký: {error}</p>
      ) : rows.length === 0 ? (
        // D238 khuôn: "khoảng im lặng" hiển thị trung tính · CẤM suy "không làm việc"
        <p style={emptyStyle}>Không có sự kiện trong khoảng này.</p>
      ) : (
        <>
          <table className="lp-table" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Thời gian</th>
                <th style={thStyle}>Nguồn</th>
                <th style={thStyle}>Loại</th>
                <th style={thStyle}>Nhân viên</th>
                <th style={thStyle}>Đối tượng</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={tdStyle}>{fmtDateTime(r.serverTime)}</td>
                  <td style={tdStyle}>{r.source}</td>
                  <td style={tdStyle}>{r.type}</td>
                  <td style={tdStyle}>{r.actorLabel}</td>
                  <td style={tdStyle}>
                    {r.targetKind ? `${r.targetKind}${r.targetRef ? `:${r.targetRef}` : ''}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {truncated && (
            <p style={{ ...emptyStyle, marginTop: '8px' }}>
              Hiển thị 50 sự kiện mới nhất. Lọc để xem xa hơn.
            </p>
          )}
        </>
      )}
    </div>
  );
}

// Client Date-coerce (feedback_unstable_cache HARD): serverTime là ISO string;
// fmtDateTime từ @/lib/format handle string|Date|null | undefined (ARCH §5 nhà chung).

const filterBarStyle: React.CSSProperties = {
  display: 'flex',
  gap: '12px',
  flexWrap: 'wrap',
  alignItems: 'flex-end',
  marginBottom: '16px',
};
const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  fontSize: '13px',
  color: 'var(--text-secondary)',
};
const inputStyle: React.CSSProperties = {
  padding: '6px 8px',
  border: '1px solid var(--border-decorative)',
  borderRadius: '4px',
  minWidth: '180px',
  marginTop: '4px',
};
const btnStyle: React.CSSProperties = {
  padding: '8px 16px',
  border: '1px solid var(--border-decorative)',
  borderRadius: '4px',
  background: 'var(--surface-raised)',
  cursor: 'pointer',
  fontSize: '14px',
};
const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: '14px',
};
const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '8px',
  borderBottom: '2px solid var(--border-decorative)',
  fontWeight: 600,
};
const tdStyle: React.CSSProperties = {
  padding: '8px',
  borderBottom: '1px solid var(--border-subtle)',
};
const emptyStyle: React.CSSProperties = {
  color: 'var(--text-secondary)',
  padding: '24px 0',
  textAlign: 'center',
  fontStyle: 'italic',
};
