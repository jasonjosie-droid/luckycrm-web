'use client';

import { useEffect, useState } from 'react';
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
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 24, marginBottom: 8 }}>⏰ Job Schedule</h1>
      <p style={{ color: '#666', marginBottom: 24 }}>SYSTEM + OWNER cấu hình cadence per jobKey (crawler hoặc system job). Cron chạy `/api/cron/tick` mỗi 5min sẽ dispatch job theo lịch qua registry (M6 · D13).</p>

      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ background: '#f5f5f5' }}>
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
              <tr key={j.jobKey} style={{ borderBottom: '1px solid #eee' }}>
                <td style={{ padding: 10, fontWeight: 600 }}>{j.jobKey}</td>
                <td style={{ padding: 10, color: '#555', fontSize: 13 }}>{j.label}</td>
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
                  <input type="checkbox" checked={enabled} onChange={(e) => save(j.jobKey, { enabled: e.target.checked })} disabled={saving === j.jobKey} />
                </td>
                <td style={{ padding: 10, fontSize: 12, color: '#666' }}>
                  {s?.lastRunAt ? new Date(s.lastRunAt).toLocaleString() : '—'}
                  {(() => {
                    // M6-b F2 · chip cảnh báo lịch câm (schedule-health.ts).
                    // Chỉ hiển thị khi enabled + cadence != 'manual'. Không thêm cột riêng.
                    const health = s
                      ? scheduleHealth({ enabled: s.enabled, cadence: s.cadence, lastRunAt: s.lastRunAt })
                      : null;
                    if (!health) return null;
                    const bg = health.level === 'error' ? '#fee2e2' : '#fef3c7';
                    const fg = health.level === 'error' ? '#991b1b' : '#854d0e';
                    const border = health.level === 'error' ? '#fca5a5' : '#fcd34d';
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
                <td style={{ padding: 10, fontSize: 12, color: '#666' }}>{s?.nextRunAt ? new Date(s.nextRunAt).toLocaleString() : '—'}</td>
                <td style={{ padding: 10 }}>
                  {j.kind === 'crawler' ? (
                    <button onClick={() => trigger(j.jobKey)} style={{ padding: '4px 10px', background: '#0070f3', color: 'white', border: 0, cursor: 'pointer' }}>🚀 Trigger</button>
                  ) : (
                    <span style={{ color: '#999', fontSize: 12 }}>system job</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ marginTop: 24, padding: 12, background: '#fff8e1', border: '1px solid #ffb300', fontSize: 13 }}>
        <b>Setup cron trên droplet</b> — 2 bước, chạy 1 lần rồi lịch tự động qua registry (M6 · D13).

        <div style={{ marginTop: 10 }}>
          <b>Bước 1</b> — tạo <code>/opt/luckycrm/cron-tick.sh</code> (đọc token từ container LÚC CHẠY):
          <pre style={{ background: '#1f2937', color: '#f9fafb', padding: 10, marginTop: 6, borderRadius: 4, fontSize: 12, overflowX: 'auto' }}>{`#!/bin/sh
TOKEN=$(docker exec luckycrm_web printenv CRON_TOKEN 2>/dev/null)
[ -z "$TOKEN" ] && { echo "$(date -Is) ERROR: khong doc duoc CRON_TOKEN"; exit 1; }
echo "$(date -Is) tick:"
curl -sS -m 60 -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/cron/tick
echo ""`}</pre>
          Rồi <code>chmod +x /opt/luckycrm/cron-tick.sh</code>.
        </div>

        <div style={{ marginTop: 10 }}>
          <b>Bước 2</b> — <code>crontab -e</code>, MỘT dòng duy nhất:
          <pre style={{ background: '#1f2937', color: '#f9fafb', padding: 10, marginTop: 6, borderRadius: 4, fontSize: 12, overflowX: 'auto' }}>{`*/5 * * * * /opt/luckycrm/cron-tick.sh >> /var/log/luckycrm-cron-tick.log 2>&1`}</pre>
        </div>

        <div style={{ marginTop: 12, padding: 8, background: '#fef2f2', border: '1px solid #fca5a5', color: '#991b1b', fontSize: 12 }}>
          🟥 <b>Cảnh báo:</b> crontab KHÔNG kế thừa biến môi trường của shell — đừng dùng
          <code style={{ margin: '0 4px' }}>$CRON_TOKEN</code>
          trực tiếp trong dòng crontab. Nếu dán vậy sẽ expand thành rỗng → 401 → không job nào chạy,
          bao giờ. Script Bước 1 đọc token qua <code>docker exec</code> ngay lúc chạy nên tránh bẫy đó.
        </div>

        <div style={{ marginTop: 8, padding: 8, background: '#fefce8', border: '1px solid #fde047', color: '#854d0e', fontSize: 12 }}>
          Nếu <code>crontab -l</code> đã có dòng gọi <code>/api/cron/discovery</code> thì XOÁ —
          <code style={{ margin: '0 4px' }}>tickJobs</code> đã bao nhóm crawler, để cả hai sẽ tranh
          nhau dispatch job crawler.
        </div>
      </div>
    </div>
  );
}
