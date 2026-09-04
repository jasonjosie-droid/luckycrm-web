'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { relTime } from '@/lib/format';

type Device = { id: number; deviceId: string; extensionVersion: string | null; gpmProfileName: string | null; lastSeenAt: string | null; firstSeenAt: string | null; syncCount: number };
type Command = { id: number; deviceId: string; kind: string; status: string; issuedAt: string; deliveredAt: string | null; ackedAt: string | null; expiresAt: string; payload: string | null; result: string | null };

const KINDS = [
  { id: 'sync-now',    label: 'Sync now',      hint: 'Trigger full sync ngay lập tức trên tab active' },
  { id: 'refresh-cid', label: 'Refresh CID',   hint: 'Re-fetch RPC cho CID cụ thể (payload: {cid})' },
  { id: 'open-cid',    label: 'Open CID',      hint: 'Mở tab tới ads.google.com/aw/overview?ocid=CID' },
  { id: 'cycle-all',   label: 'Cycle all',     hint: 'Chạy account cycler qua tất cả discovered CID' },
  { id: 'ping',        label: 'Ping',          hint: 'Kiểm tra device có online + healthy không' },
  { id: 'restart',     label: 'Restart',       hint: 'Reload service worker + clear queue' },
];

const STATUS_COLOR: Record<string, string> = {
  PENDING: 'var(--status-warn-fg)', DELIVERED: 'var(--action-primary-bg)', ACK: 'var(--badge-good-bg)', FAILED: 'var(--badge-bad-bg)', EXPIRED: 'var(--text-secondary)',
};

function isOnline(lastSeenAt: string | null): boolean {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < 60_000;
}

export default function DevicesClient({ devices, recentCommands }: { devices: Device[]; recentCommands: Command[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [kind, setKind] = useState('sync-now');
  const [payload, setPayload] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCommand() {
    if (!selected) { setMsg({ text: 'Chọn device trước', ok: false }); return; }
    let payloadObj: Record<string, unknown> | undefined;
    if (payload.trim()) {
      try { payloadObj = JSON.parse(payload); } catch { setMsg({ text: 'Payload không phải JSON hợp lệ', ok: false }); return; }
    }
    setBusy(true); setMsg(null);
    const res = await fetch(`/api/devices/${encodeURIComponent(selected)}/command`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, payload: payloadObj, ttlSeconds: 300 }),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setMsg({ text: `Command queued #${j.commandId}`, ok: true }); router.refresh(); }
    else setMsg({ text: j.error || 'Fail', ok: false });
  }

  const selectedKind = KINDS.find((k) => k.id === kind);

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        <div className="lg:col-span-2 card overflow-hidden">
          <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)' }}>Devices ({devices.length})</div>
          <div className="lp-table-wrap">
            <table className="lp-table">
              <thead><tr><th></th><th>Device ID</th><th>Version</th><th>GPM Profile</th><th>Syncs</th><th>Last seen</th></tr></thead>
              <tbody>
                {devices.map((d) => {
                  const online = isOnline(d.lastSeenAt);
                  const isSelected = selected === d.deviceId;
                  return (
                    <tr key={d.id} onClick={() => setSelected(d.deviceId)} style={{ cursor: 'pointer', background: isSelected ? 'var(--surface)' : undefined }}>
                      <td><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 999, background: online ? 'var(--badge-good-bg)' : 'var(--text-secondary)' }} /></td>
                      <td className="font-mono text-xs">{d.deviceId.slice(0, 12)}…</td>
                      <td className="text-xs">{d.extensionVersion || '—'}</td>
                      <td className="text-xs">{d.gpmProfileName || '—'}</td>
                      <td className="font-mono text-xs">{d.syncCount}</td>
                      <td className="text-xs muted">{d.lastSeenAt ? relTime(d.lastSeenAt) : 'never'}</td>
                    </tr>
                  );
                })}
                {devices.length === 0 && <tr><td colSpan={6} className="text-center muted py-8">Chưa có device — chờ extension sync lần đầu.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card p-5">
          <div className="font-semibold mb-3">Push command</div>
          {selected ? (
            <div className="text-xs muted mb-2 font-mono">→ {selected.slice(0, 24)}…</div>
          ) : (
            <div className="text-xs muted mb-2">Chọn 1 device ở table bên trái</div>
          )}
          <div className="text-xs muted mb-1">Kind:</div>
          <select className="lp-input mb-2" value={kind} onChange={(e) => setKind(e.target.value)}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <div className="text-xs muted mb-3">{selectedKind?.hint}</div>
          {(kind === 'refresh-cid' || kind === 'open-cid') && (
            <>
              <div className="text-xs muted mb-1">Payload (JSON):</div>
              <input className="lp-input font-mono mb-3" style={{ fontSize: 12 }} placeholder='{"cid":"348-992-7562"}' value={payload} onChange={(e) => setPayload(e.target.value)} />
            </>
          )}
          <button className="lp-btn lp-btn-primary w-full" onClick={sendCommand} disabled={!selected || busy}>{busy ? 'Sending…' : 'Send command'}</button>
          {msg && <div className="text-xs mt-2" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</div>}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)' }}>Recent commands (50 gần nhất)</div>
        <div className="lp-table-wrap">
          <table className="lp-table">
            <thead><tr><th>Khi</th><th>Device</th><th>Kind</th><th>Status</th><th>Delivered</th><th>Acked</th><th>Payload / Result</th></tr></thead>
            <tbody>
              {recentCommands.map((c) => (
                <tr key={c.id}>
                  <td className="text-xs muted">{relTime(c.issuedAt)}</td>
                  <td className="font-mono text-xs">{c.deviceId.slice(0, 12)}…</td>
                  <td className="text-xs font-mono">{c.kind}</td>
                  <td><span className="text-xs font-strong" style={{ color: STATUS_COLOR[c.status] || 'var(--text-secondary)' }}>{c.status}</span></td>
                  <td className="text-xs muted">{c.deliveredAt ? relTime(c.deliveredAt) : '—'}</td>
                  <td className="text-xs muted">{c.ackedAt ? relTime(c.ackedAt) : '—'}</td>
                  <td className="text-xs font-mono muted" style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.result || c.payload || '—'}</td>
                </tr>
              ))}
              {recentCommands.length === 0 && <tr><td colSpan={7} className="text-center muted py-6">Chưa có command nào.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-soft p-4 mt-5 text-xs muted">
        <strong className="ink">Cơ chế:</strong> Extension mở SSE tới <code>/api/extension/stream?deviceId=X</code> (Bearer <code>EXTENSION_DEVICE_TOKEN</code>).
        Server flush pending commands ngay khi connect + push realtime khi có command mới (in-memory bus). Extension execute + POST ack tới <code>/api/extension/ack</code> với result JSON.
        Heartbeat 25s giữ connection alive + touch <code>lastSeenAt</code>. Command TTL 300s — expire nếu extension offline.
      </div>
    </>
  );
}
