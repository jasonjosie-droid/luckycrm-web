'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { scheduleHealth } from '@/lib/cron/schedule-health';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Schedule = {
  id: string; platform: string; cadence: 'manual' | 'daily' | 'weekly';
  hourUtc: number | null; dayOfWeek: number | null; enabled: boolean;
  lastRunAt: string | null; nextRunAt: string | null;
};

// money-backlog · M6 (2026-08-07) — jobs từ registry (server-side page.tsx),
// bao gồm cả crawler (kind='crawler') và system job như 'alerts' (kind='system').
type JobDef = { jobKey: string; label: string; kind: 'system' | 'crawler' };

export default function ScheduleForm({ jobs }: { jobs: JobDef[] }) {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => { refresh(); }, []);
  async function refresh() {
    const res = await fetch('/api/schedule');
    const data = await res.json();
    if (data.ok) setSchedules(data.schedules);
  }

  async function save(jobKey: string, patch: Partial<Schedule>) {
    setSaving(jobKey);
    const existing = schedules.find((s) => s.platform === jobKey);
    await fetch('/api/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform: jobKey,
        cadence: patch.cadence ?? existing?.cadence ?? 'manual',
        hourUtc: patch.hourUtc ?? existing?.hourUtc ?? 0,
        dayOfWeek: patch.dayOfWeek ?? existing?.dayOfWeek ?? 1,
        enabled: patch.enabled ?? existing?.enabled ?? true,
      }),
    });
    await refresh();
    setSaving(null);
  }

  async function trigger(jobKey: string) {
    const res = await fetch(`/api/crawl/${jobKey}?limit=100`);
    if (!res.ok) { alert(`HTTP ${res.status}`); return; }
    alert(`Trigger sent — mở tab /campaigns/bulk-generator hoặc theo dõi qua /api/crawl/jobs?platform=${jobKey}`);
    // For proper progress UX, mở SSE stream trong 1 modal riêng. Skeleton này chỉ trigger.
  }

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <h1 className="text-2xl font-bold mb-2 inline-flex items-center gap-1.5"><Icon name="schedule" size={20} /> Job Schedule</h1>
      <p className="muted text-sm mb-6">SYSTEM + FOUNDER cấu hình cadence per jobKey (crawler hoặc system job). Cron chạy `/api/cron/tick` mỗi 5min sẽ dispatch job theo lịch qua registry (M6 · D13).</p>

      <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ background: 'var(--surface-raised)' }}>
            <th style={{ padding: 10, textAlign: 'left' }}>Job Key</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Label</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Cadence</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Hour (UTC)</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Day of Week</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Enabled</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Last Run</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Next Run</th>
            <th style={{ padding: 10 }}>Action</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => {
            const s = schedules.find((x) => x.platform === j.jobKey);
            const cadence = s?.cadence || 'manual';
            const hourUtc = s?.hourUtc ?? 0;
            const dayOfWeek = s?.dayOfWeek ?? 1;
            const enabled = s?.enabled ?? true;
            return (
              <tr key={j.jobKey} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: 10, fontWeight: 600 }}>{j.jobKey}</td>
                <td className="muted" style={{ padding: 10, fontSize: 13 }}>{j.label}</td>
                <td style={{ padding: 10 }}>
                  <select value={cadence} onChange={(e) => save(j.jobKey, { cadence: e.target.value as Schedule['cadence'] })} disabled={saving === j.jobKey}>
                    <option value="manual">Manual</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </td>
                <td style={{ padding: 10 }}>
                  {cadence !== 'manual' && (
                    <input type="number" min={0} max={23} value={hourUtc} onChange={(e) => save(j.jobKey, { hourUtc: Number(e.target.value) })} disabled={saving === j.jobKey} style={{ width: 60 }} />
                  )}
                </td>
                <td style={{ padding: 10 }}>
                  {cadence === 'weekly' && (
                    <select value={dayOfWeek} onChange={(e) => save(j.jobKey, { dayOfWeek: Number(e.target.value) })} disabled={saving === j.jobKey}>
                      {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                    </select>
                  )}
                </td>
                <td style={{ padding: 10 }}>
                  <input type="checkbox" className="lp-checkbox" checked={enabled} onChange={(e) => save(j.jobKey, { enabled: e.target.checked })} disabled={saving === j.jobKey} />
                </td>
                <td className="muted" style={{ padding: 10, fontSize: 12 }}>
                  {s?.lastRunAt ? new Date(s.lastRunAt).toLocaleString() : '—'}
                  {(() => {
                    // M6-b F2 · chip cảnh báo lịch câm (schedule-health.ts).
                    // Chỉ hiển thị khi enabled + cadence != 'manual'. Không thêm cột riêng.
                    const health = s
                      ? scheduleHealth({ enabled: s.enabled, cadence: s.cadence, lastRunAt: s.lastRunAt })
                      : null;
                    if (!health) return null;
                    const bg = health.level === 'error' ? 'var(--status-bad-bg)' : 'var(--status-warn-bg)';
                    const fg = health.level === 'error' ? 'var(--status-bad-fg)' : 'var(--status-warn-fg)';
                    const border = health.level === 'error' ? 'var(--status-bad-bg)' : 'var(--badge-warn-bg)';
                    return (
                      <span style={{
                        marginLeft: 6, padding: '2px 6px', borderRadius: 4,
                        background: bg, color: fg, border: `1px solid ${border}`,
                        fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
                      }}>
                        {health.label}
                      </span>
                    );
                  })()}
                </td>
                <td className="muted" style={{ padding: 10, fontSize: 12 }}>{s?.nextRunAt ? new Date(s.nextRunAt).toLocaleString() : '—'}</td>
                <td style={{ padding: 10 }}>
                  {j.kind === 'crawler' ? (
                    <button onClick={() => trigger(j.jobKey)} className="inline-flex items-center gap-1" style={{ padding: '4px 10px', background: 'var(--action-primary-bg)', color: 'var(--action-primary-fg)', border: 0, borderRadius: 4, cursor: 'pointer', fontSize: 12 }}><Icon name="rocket_launch" size={12} /> Trigger</button>
                  ) : (
                    <span className="muted" style={{ fontSize: 12 }}>system job</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ marginTop: 24, padding: 12, background: 'var(--status-warn-bg)', border: '1px solid var(--badge-warn-bg)', fontSize: 13 }}>
        <b>Lịch chạy tự động</b> — bên trong ứng dụng (M8 · 2026-08-07). Không cần cấu hình gì thêm trên droplet.
        Chỉ cần bật job ở bảng phía trên là hệ thống tự tick theo <code>SCHEDULER_INTERVAL_MS</code> (mặc định 60s).
        Muốn tắt toàn bộ scheduler thì đặt biến môi trường <code>SCHEDULER_DISABLED=1</code> rồi restart container.
      </div>
    </div>
  );
}
