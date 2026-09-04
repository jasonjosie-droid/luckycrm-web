'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MONEY_LABELS } from '@/lib/field-registry';

type Alert = {
  id: number;
  type: string;
  severity: string;
  title: string;
  message: string | null;
  relatedCid: string | null;
  status: string;
  firstSeenAt: string | Date;
  lastSeenAt: string | Date;
  resolvedAt: string | Date | null;
};

const ACTIONS: Array<{ key: string; label: string; show: (s: string) => boolean }> = [
  { key: 'ACKNOWLEDGED', label: 'Đã ghi nhận', show: (s) => s === 'OPEN' },
  { key: 'RESOLVED',     label: 'Đã xử lý',    show: (s) => s !== 'RESOLVED' },
  { key: 'IGNORED',      label: 'Bỏ qua',      show: (s) => s === 'OPEN' || s === 'ACKNOWLEDGED' },
  { key: 'OPEN',         label: 'Mở lại',      show: (s) => s !== 'OPEN' },
];

const TYPE_LABELS: Record<string, string> = {
  ACCOUNT_STALE: 'Tài khoản chưa sync',
  COMMISSION_OVERDUE_3D: `${MONEY_LABELS.hoaHong.label} quá hạn 3 ngày`,
  BALANCE_LOW: 'Số dư thấp',
  BALANCE_ZERO: 'Hết số dư',
  SPEND_ANOMALY: 'Chi tiêu bất thường',
};

function sevColor(s: string) {
  if (s === 'CRITICAL') return 'var(--badge-bad-bg)';
  if (s === 'HIGH') return 'var(--badge-bad-bg)';
  if (s === 'MEDIUM') return 'var(--text-primary)';
  return 'var(--text-secondary)';
}

function statusBadge(s: string) {
  const colors: Record<string, { bg: string; fg: string }> = {
    OPEN: { bg: 'var(--status-bad-bg)', fg: 'var(--badge-bad-bg)' },
    ACKNOWLEDGED: { bg: 'var(--surface-raised)', fg: 'var(--text-secondary)' },
    RESOLVED: { bg: 'var(--status-good-bg)', fg: 'var(--badge-good-bg)' },
    IGNORED: { bg: 'var(--surface-raised)', fg: 'var(--text-secondary)' },
  };
  const c = colors[s] || colors.OPEN;
  return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold" style={{ background: c.bg, color: c.fg }}>{s}</span>;
}

function fmtRel(iso: string | Date | null | undefined) {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  const ms = Date.now() - t;
  if (Number.isNaN(ms)) return '—';
  const min = Math.floor(ms / 60000);
  if (min < 60) return `${min}p`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return new Date(iso).toLocaleDateString('vi-VN');
}

export default function AlertsClient({ initial, canWrite }: { initial: Alert[]; canWrite: boolean }) {
  const router = useRouter();
  const [alerts, setAlerts] = useState(initial);
  const [busy, setBusy] = useState<number | null>(null);
  const [filter, setFilter] = useState<'OPEN' | 'ALL' | 'ACKNOWLEDGED' | 'RESOLVED' | 'IGNORED'>('OPEN');

  async function act(alertId: number, action: string) {
    setBusy(alertId);
    const res = await fetch(`/api/alerts/${alertId}/action`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    setBusy(null);
    if (res.ok) {
      const { alert } = await res.json();
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, ...alert } : a)));
    }
  }

  async function runStale() {
    setBusy(-1);
    await fetch('/api/alerts/run', { method: 'POST' });
    setBusy(null);
    router.refresh();
  }

  const filtered = filter === 'ALL' ? alerts : alerts.filter((a) => a.status === filter);

  return (
    <>
      <div className="flex gap-2 mb-3">
        {(['OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'IGNORED', 'ALL'] as const).map((f) => (
          <button key={f}
            className="lp-btn"
            style={{ background: filter === f ? 'var(--ink)' : 'var(--surface-panel)', color: filter === f ? 'var(--surface-panel)' : 'var(--ink)' }}
            onClick={() => setFilter(f)}>
            {f} {f === 'ALL' ? `(${alerts.length})` : `(${alerts.filter((a) => a.status === f).length})`}
          </button>
        ))}
        <div className="flex-1" />
        {canWrite && <button className="lp-btn" onClick={runStale} disabled={busy === -1}>{busy === -1 ? 'Đang quét…' : 'Quét lại tài khoản chưa sync'}</button>}
      </div>

      <div className="card overflow-hidden">
        <table className="lp-table hidden md:table">
          <thead>
            <tr><th>Severity</th><th>Type</th><th>Title</th><th>CID</th><th>Status</th><th>First</th><th>Last</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {filtered.map((a) => (
              <tr key={a.id}>
                <td><span className="text-xs font-strong" style={{ color: sevColor(a.severity) }}>{a.severity}</span></td>
                <td className="text-xs">{TYPE_LABELS[a.type] ?? a.type}</td>
                <td>
                  <div className="font-medium">{a.title}</div>
                  {a.message && <div className="text-xs muted mt-0.5">{a.message}</div>}
                </td>
                <td className="font-mono text-xs muted">{a.relatedCid || '—'}</td>
                <td>{statusBadge(a.status)}</td>
                <td className="text-xs muted">{fmtRel(a.firstSeenAt)}</td>
                <td className="text-xs muted">{fmtRel(a.lastSeenAt)}</td>
                <td>
                  <div className="flex gap-1">
                    {canWrite ? ACTIONS.filter((act) => act.show(a.status)).map((act) => (
                      <button key={act.key}
                        className="lp-btn"
                        style={{ height: 26, padding: '0 8px', fontSize: 11 }}
                        disabled={busy === a.id}
                        onClick={() => actOnAlert(a.id, act.key)}>
                        {act.label}
                      </button>
                    )) : <span className="text-xs muted">—</span>}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={8} className="text-center muted py-8">Không có alert phù hợp filter.</td></tr>}
          </tbody>
        </table>
        <ul className="lp-mobile-card-list md:hidden">
          {filtered.map((a) => (
            <li key={a.id} className="lp-mobile-card">
              <div className="lp-mobile-card-header">
                <span className="text-xs font-strong" style={{ color: sevColor(a.severity) }}>{a.severity}</span>
                {statusBadge(a.status)}
              </div>
              <div className="font-medium">{a.title}</div>
              {a.message && <div className="text-xs muted">{a.message}</div>}
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">Type</span>
                <span className="lp-mobile-card-value text-xs">{TYPE_LABELS[a.type] ?? a.type}</span>
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">CID</span>
                <span className="lp-mobile-card-value font-mono text-xs muted">{a.relatedCid || '—'}</span>
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">First / Last</span>
                <span className="lp-mobile-card-value text-xs muted">{fmtRel(a.firstSeenAt)} / {fmtRel(a.lastSeenAt)}</span>
              </div>
              {canWrite && (
                <div className="lp-mobile-card-footer">
                  {ACTIONS.filter((act) => act.show(a.status)).map((act) => (
                    <button key={act.key}
                      className="lp-btn"
                      style={{ height: 32, padding: '0 12px', fontSize: 12 }}
                      disabled={busy === a.id}
                      onClick={() => actOnAlert(a.id, act.key)}>
                      {act.label}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
          {filtered.length === 0 && <li className="lp-mobile-card muted text-center py-8">Không có alert phù hợp filter.</li>}
        </ul>
      </div>
    </>
  );

  function actOnAlert(id: number, action: string) { return act(id, action); }
}
