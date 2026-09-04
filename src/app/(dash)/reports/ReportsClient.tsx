'use client';

import { useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { useRouter } from 'next/navigation';
import { fmtDateTime, relTime } from '@/lib/format';

type Report = {
  id: number; name: string; kind: string; cron: string;
  channels: string; recipients: string;
  enabled: boolean;
  lastRunAt: string | Date | null; lastRunStatus: string | null; lastRunError: string | null;
  nextDueAt: string | Date | null;
};
type Run = {
  id: number; reportName: string; kind: string; status: string; durationMs: number;
  emailsSent: number; telegramSent: number; inappSent: number; errorMessage: string | null; createdAt: string | Date;
};
type User = { id: number; name: string; email: string };
type TgConfig = { id: number; name: string; chatId: string };

const KINDS = [
  { key: 'DAILY_SUMMARY',   label: 'Daily',   cronHint: '0 8 * * *  (8h sáng mỗi ngày)' },
  { key: 'WEEKLY_SUMMARY',  label: 'Weekly',  cronHint: '0 9 * * 1  (9h sáng thứ 2)' },
  { key: 'MONTHLY_SUMMARY', label: 'Monthly', cronHint: '0 9 1 * *  (9h sáng ngày 1 mỗi tháng)' },
];

export default function ReportsClient({ reports, users, telegramConfigs, recentRuns }: { reports: Report[]; users: User[]; telegramConfigs: TgConfig[]; recentRuns: Run[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<'list' | 'new' | 'runs'>('list');
  const [form, setForm] = useState({
    name: 'Daily team summary',
    kind: 'DAILY_SUMMARY',
    cron: '0 8 * * *',
    email: true,
    telegram: false,
    inapp: true,
    userIds: [] as number[],
    extraEmails: '',
    tgConfigIds: [] as number[],
  });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!form.name || !form.cron) { setMsg({ text: 'Thiếu name/cron', ok: false }); return; }
    setBusy(true);
    const channels = [
      ...(form.email ? ['email'] : []),
      ...(form.telegram ? ['telegram'] : []),
      ...(form.inapp ? ['inapp'] : []),
    ];
    const recipients = {
      userIds: form.userIds,
      extraEmails: form.extraEmails.split(',').map((s) => s.trim()).filter(Boolean),
      telegramConfigIds: form.tgConfigIds,
    };
    const res = await fetch('/api/reports', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: form.name, kind: form.kind, cron: form.cron, channels, recipients }),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setMsg({ text: 'Đã tạo report', ok: true }); router.refresh(); setTab('list'); }
    else setMsg({ text: j.error || 'Lỗi', ok: false });
  }

  async function toggle(r: Report) {
    await fetch(`/api/reports/${r.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !r.enabled }),
    });
    router.refresh();
  }

  async function del(r: Report) {
    if (!confirm(`Xoá report "${r.name}"?`)) return;
    await fetch(`/api/reports/${r.id}`, { method: 'DELETE' });
    router.refresh();
  }

  async function runNow(r: Report) {
    setBusy(true);
    const res = await fetch(`/api/reports/${r.id}/run`, { method: 'POST' });
    setBusy(false);
    const j = await res.json();
    setMsg({ text: res.ok ? `Đã chạy: ${j.result?.emailsSent || 0} email, ${j.result?.telegramSent || 0} tg, ${j.result?.inappSent || 0} inapp` : (j.error || 'Lỗi'), ok: res.ok });
    router.refresh();
  }

  return (
    <>
      <div className="flex gap-2 mb-4">
        {(['list', 'new', 'runs'] as const).map((t) => (
          <button key={t} className="lp-btn" style={{ background: tab === t ? 'var(--ink)' : 'var(--surface-panel)', color: tab === t ? 'var(--surface-panel)' : 'var(--ink)' }} onClick={() => setTab(t)}>
            {t === 'list' ? `Reports (${reports.length})` : t === 'new' ? 'Thêm report' : `Recent runs (${recentRuns.length})`}
          </button>
        ))}
        <div className="flex-1" />
        <a href="/api/reports/preview?kind=DAILY_SUMMARY&name=Preview&format=html" target="_blank" rel="noreferrer" className="lp-btn" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Icon name="visibility" size={13} /> Preview daily HTML</a>
        {msg && <span className="text-xs self-center" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
      </div>

      {tab === 'list' && (
        <div className="card overflow-hidden">
          <table className="lp-table hidden md:table">
            <thead><tr><th>Name</th><th>Kind</th><th>Cron</th><th>Channels</th><th>Last run</th><th>Next due</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {reports.map((r) => {
                const channels = JSON.parse(r.channels || '[]') as string[];
                return (
                  <tr key={r.id} style={r.enabled ? undefined : { opacity: 0.5 }}>
                    <td className="font-medium">{r.name}</td>
                    <td className="font-mono text-xs">{r.kind}</td>
                    <td className="font-mono text-xs">{r.cron}</td>
                    <td className="text-xs">{channels.join(' · ')}</td>
                    <td className="text-xs muted">{r.lastRunAt ? `${relTime(r.lastRunAt)} (${r.lastRunStatus || '?'})` : '—'}</td>
                    <td className="text-xs muted">{r.nextDueAt ? fmtDateTime(r.nextDueAt) : '—'}</td>
                    <td><span className="text-xs font-semibold" style={{ color: r.enabled ? 'var(--badge-good-bg)' : 'var(--text-secondary)' }}>{r.enabled ? 'ENABLED' : 'DISABLED'}</span></td>
                    <td>
                      <div className="flex gap-1">
                        <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => runNow(r)} disabled={busy}>Run now</button>
                        <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => toggle(r)}>{r.enabled ? 'Disable' : 'Enable'}</button>
                        <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(r)}>Xoá</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {reports.length === 0 && <tr><td colSpan={8} className="text-center muted py-8">Chưa có scheduled report. Bấm <strong>Thêm report</strong> ở trên.</td></tr>}
            </tbody>
          </table>
          <ul className="lp-mobile-card-list md:hidden">
            {reports.map((r) => {
              const channels = JSON.parse(r.channels || '[]') as string[];
              return (
                <li key={r.id} className="lp-mobile-card" style={r.enabled ? undefined : { opacity: 0.5 }}>
                  <div className="lp-mobile-card-header">
                    <span>{r.name}</span>
                    <span className="text-xs font-semibold" style={{ color: r.enabled ? 'var(--badge-good-bg)' : 'var(--text-secondary)' }}>{r.enabled ? 'ENABLED' : 'DISABLED'}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Kind</span>
                    <span className="lp-mobile-card-value font-mono text-xs">{r.kind}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Cron</span>
                    <span className="lp-mobile-card-value font-mono text-xs">{r.cron}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Channels</span>
                    <span className="lp-mobile-card-value text-xs">{channels.join(' · ')}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Last run</span>
                    <span className="lp-mobile-card-value text-xs muted">{r.lastRunAt ? `${relTime(r.lastRunAt)} (${r.lastRunStatus || '?'})` : '—'}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Next due</span>
                    <span className="lp-mobile-card-value text-xs muted">{r.nextDueAt ? fmtDateTime(r.nextDueAt) : '—'}</span>
                  </div>
                  <div className="lp-mobile-card-footer">
                    <button className="lp-btn" style={{ height: 32, padding: '0 12px', fontSize: 12 }} onClick={() => runNow(r)} disabled={busy}>Run now</button>
                    <button className="lp-btn" style={{ height: 32, padding: '0 12px', fontSize: 12 }} onClick={() => toggle(r)}>{r.enabled ? 'Disable' : 'Enable'}</button>
                    <button className="lp-btn" style={{ height: 32, padding: '0 12px', fontSize: 12, color: 'var(--data-neg)' }} onClick={() => del(r)}>Xoá</button>
                  </div>
                </li>
              );
            })}
            {reports.length === 0 && <li className="lp-mobile-card muted text-center py-8">Chưa có scheduled report. Bấm <strong>Thêm report</strong> ở trên.</li>}
          </ul>
        </div>
      )}

      {tab === 'new' && (
        <div className="card p-5 max-w-3xl">
          <h2 className="font-semibold mb-4">Tạo scheduled report</h2>
          <div className="space-y-3">
            <label className="block">
              <span className="text-xs muted">Tên</span>
              <input className="lp-input mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs muted">Kind</span>
                <select className="lp-input mt-1" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value, cron: KINDS.find((k) => k.key === e.target.value)?.cronHint.split(' ')[0] || form.cron })}>
                  {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-xs muted">Cron expression</span>
                <input className="lp-input mt-1 font-mono" value={form.cron} onChange={(e) => setForm({ ...form, cron: e.target.value })} placeholder="0 8 * * *" />
                <span className="text-xs muted">{KINDS.find((k) => k.key === form.kind)?.cronHint}</span>
              </label>
            </div>

            <div>
              <span className="text-xs muted">Channels</span>
              <div className="flex gap-3 mt-1">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="lp-checkbox" checked={form.email} onChange={(e) => setForm({ ...form, email: e.target.checked })} /> Email (Resend)</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="lp-checkbox" checked={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.checked })} /> Telegram</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="lp-checkbox" checked={form.inapp} onChange={(e) => setForm({ ...form, inapp: e.target.checked })} /> In-app</label>
              </div>
            </div>

            {(form.email || form.inapp) && (
              <label className="block">
                <span className="text-xs muted">Users (multi-select)</span>
                <select className="lp-input mt-1" multiple value={form.userIds.map(String)} onChange={(e) => setForm({ ...form, userIds: [...e.target.selectedOptions].map((o) => Number(o.value)) })} style={{ height: 'auto', minHeight: 80 }}>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}
                </select>
              </label>
            )}

            {form.email && (
              <label className="block">
                <span className="text-xs muted">Extra emails (comma-separated)</span>
                <input className="lp-input mt-1" value={form.extraEmails} onChange={(e) => setForm({ ...form, extraEmails: e.target.value })} placeholder="ceo@company.com, ops@company.com" />
              </label>
            )}

            {form.telegram && (
              <label className="block">
                <span className="text-xs muted">Telegram configs (để trống = tất cả DEFAULT)</span>
                <select className="lp-input mt-1" multiple value={form.tgConfigIds.map(String)} onChange={(e) => setForm({ ...form, tgConfigIds: [...e.target.selectedOptions].map((o) => Number(o.value)) })} style={{ height: 'auto', minHeight: 60 }}>
                  {telegramConfigs.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.chatId}</option>)}
                </select>
              </label>
            )}

            <button className="lp-btn lp-btn-primary" onClick={create} disabled={busy}>{busy ? '…' : 'Tạo'}</button>
          </div>
        </div>
      )}

      {tab === 'runs' && (
        <div className="card overflow-hidden">
          <table className="lp-table hidden md:table">
            <thead><tr><th>When</th><th>Report</th><th>Status</th><th>Duration</th><th>Sent</th><th>Error</th></tr></thead>
            <tbody>
              {recentRuns.map((r) => (
                <tr key={r.id}>
                  <td className="text-xs muted">{fmtDateTime(r.createdAt)}</td>
                  <td className="font-medium">{r.reportName}</td>
                  <td><span className="text-xs font-semibold" style={{ color: r.status === 'OK' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{r.status}</span></td>
                  <td className="text-xs muted font-mono">{r.durationMs}ms</td>
                  <td className="text-xs font-mono">{r.emailsSent} email · {r.telegramSent} tg · {r.inappSent} bell</td>
                  <td className="text-xs muted" style={{ maxWidth: 300 }}>{r.errorMessage || '—'}</td>
                </tr>
              ))}
              {recentRuns.length === 0 && <tr><td colSpan={6} className="text-center muted py-8">Chưa có run nào.</td></tr>}
            </tbody>
          </table>
          <ul className="lp-mobile-card-list md:hidden">
            {recentRuns.map((r) => (
              <li key={r.id} className="lp-mobile-card">
                <div className="lp-mobile-card-header">
                  <span className="text-xs muted">{fmtDateTime(r.createdAt)}</span>
                  <span className="text-xs font-semibold" style={{ color: r.status === 'OK' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{r.status}</span>
                </div>
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">Report</span>
                  <span className="lp-mobile-card-value font-medium">{r.reportName}</span>
                </div>
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">Duration</span>
                  <span className="lp-mobile-card-value text-xs muted font-mono">{r.durationMs}ms</span>
                </div>
                <div className="lp-mobile-card-row">
                  <span className="lp-mobile-card-label">Sent</span>
                  <span className="lp-mobile-card-value text-xs font-mono">{r.emailsSent} email · {r.telegramSent} tg · {r.inappSent} bell</span>
                </div>
                {r.errorMessage ? (
                  <div className="lp-mobile-card-row lp-mobile-card-row--stack">
                    <span className="lp-mobile-card-label">Error</span>
                    <span className="text-xs muted">{r.errorMessage}</span>
                  </div>
                ) : null}
              </li>
            ))}
            {recentRuns.length === 0 && <li className="lp-mobile-card muted text-center py-8">Chưa có run nào.</li>}
          </ul>
        </div>
      )}
    </>
  );
}
