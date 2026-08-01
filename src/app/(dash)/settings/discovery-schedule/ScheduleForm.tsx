'use client';

import { useEffect, useState } from 'react';

const PLATFORMS = ['rewardful', 'goaffpro', 'uppromote', 'google-ads-transparency'] as const;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Schedule = {
  id: string; platform: string; cadence: 'manual' | 'daily' | 'weekly';
  hourUtc: number | null; dayOfWeek: number | null; enabled: boolean;
  lastRunAt: string | null; nextRunAt: string | null;
};

export default function ScheduleForm() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => { refresh(); }, []);
  async function refresh() {
    const res = await fetch('/api/schedule');
    const data = await res.json();
    if (data.ok) setSchedules(data.schedules);
  }

  async function save(platform: string, patch: Partial<Schedule>) {
    setSaving(platform);
    const existing = schedules.find((s) => s.platform === platform);
    await fetch('/api/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platform,
        cadence: patch.cadence ?? existing?.cadence ?? 'manual',
        hourUtc: patch.hourUtc ?? existing?.hourUtc ?? 0,
        dayOfWeek: patch.dayOfWeek ?? existing?.dayOfWeek ?? 1,
        enabled: patch.enabled ?? existing?.enabled ?? true,
      }),
    });
    await refresh();
    setSaving(null);
  }

  async function trigger(platform: string) {
    const res = await fetch(`/api/crawl/${platform}?limit=100`);
    if (!res.ok) { alert(`HTTP ${res.status}`); return; }
    alert(`Trigger sent — mở tab /campaigns/bulk-generator hoặc theo dõi qua /api/crawl/jobs?platform=${platform}`);
    // For proper progress UX, mở SSE stream trong 1 modal riêng. Skeleton này chỉ trigger.
  }

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 24, marginBottom: 8 }}>⏰ Discovery Schedule</h1>
      <p style={{ color: '#666', marginBottom: 24 }}>MASTERMIND + OWNER cấu hình cadence per platform. Cron chạy `/api/cron/discovery` mỗi 5min sẽ trigger job theo lịch.</p>

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ background: '#f5f5f5' }}>
            <th style={{ padding: 10, textAlign: 'left' }}>Platform</th>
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
          {PLATFORMS.map((p) => {
            const s = schedules.find((x) => x.platform === p);
            const cadence = s?.cadence || 'manual';
            const hourUtc = s?.hourUtc ?? 0;
            const dayOfWeek = s?.dayOfWeek ?? 1;
            const enabled = s?.enabled ?? true;
            return (
              <tr key={p} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: 10, fontWeight: 600 }}>{p}</td>
                <td style={{ padding: 10 }}>
                  <select value={cadence} onChange={(e) => save(p, { cadence: e.target.value as Schedule['cadence'] })} disabled={saving === p}>
                    <option value="manual">Manual</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </td>
                <td style={{ padding: 10 }}>
                  {cadence !== 'manual' && (
                    <input type="number" min={0} max={23} value={hourUtc} onChange={(e) => save(p, { hourUtc: Number(e.target.value) })} disabled={saving === p} style={{ width: 60 }} />
                  )}
                </td>
                <td style={{ padding: 10 }}>
                  {cadence === 'weekly' && (
                    <select value={dayOfWeek} onChange={(e) => save(p, { dayOfWeek: Number(e.target.value) })} disabled={saving === p}>
                      {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                    </select>
                  )}
                </td>
                <td style={{ padding: 10 }}>
                  <input type="checkbox" checked={enabled} onChange={(e) => save(p, { enabled: e.target.checked })} disabled={saving === p} />
                </td>
                <td style={{ padding: 10, fontSize: 12, color: '#666' }}>{s?.lastRunAt ? new Date(s.lastRunAt).toLocaleString() : '—'}</td>
                <td style={{ padding: 10, fontSize: 12, color: '#666' }}>{s?.nextRunAt ? new Date(s.nextRunAt).toLocaleString() : '—'}</td>
                <td style={{ padding: 10 }}>
                  <button onClick={() => trigger(p)} style={{ padding: '4px 10px', background: '#0070f3', color: 'white', border: 0, cursor: 'pointer' }}>🚀 Trigger</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ marginTop: 24, padding: 12, background: '#fff8e1', border: '1px solid #ffb300', fontSize: 13 }}>
        <b>Setup cron trên droplet</b> (crontab -e):<br />
        <code>*/5 * * * * curl -sf -H &quot;Authorization: Bearer $CRON_TOKEN&quot; https://aff.luckycrm.net/api/cron/discovery {'>'}/dev/null 2{'>'}&amp;1</code>
      </div>
    </div>
  );
}
