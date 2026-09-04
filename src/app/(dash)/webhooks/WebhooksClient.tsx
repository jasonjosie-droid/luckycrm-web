'use client';

import { useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { useRouter } from 'next/navigation';
import { relTime } from '@/lib/format';

type Webhook = { id: number; name: string; url: string; secret: string; events: string; active: boolean; lastDeliveryAt: string | Date | null; lastStatus: string | null; totalSent: number; totalFailed: number };
type Delivery = { id: number; webhookId: number; event: string; status: string; httpStatus: number | null; attempts: number; deliveredAt: string | Date; errorMessage: string | null; responseBody: string | null; webhook: { name: string } };

const EVENTS = ['alert-created', 'sync-received', 'notification', 'cycle-progress'];

export default function WebhooksClient({ initial, recentDeliveries }: { initial: Webhook[]; recentDeliveries: Delivery[] }) {
  const router = useRouter();
  const [webhooks, setWebhooks] = useState(initial);
  const [form, setForm] = useState<{ name: string; url: string; events: string[] }>({ name: '', url: '', events: ['alert-created'] });
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [revealSecret, setRevealSecret] = useState<{ id: number; secret: string } | null>(null);

  async function create() {
    if (!form.name || !form.url) { setMsg({ text: 'Thiếu name/url', ok: false }); return; }
    setBusy(true);
    const res = await fetch('/api/webhooks', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) {
      setRevealSecret({ id: j.webhook.id, secret: j.webhook.secret });
      setForm({ name: '', url: '', events: ['alert-created'] });
      router.refresh();
    } else setMsg({ text: j.error || 'Lỗi', ok: false });
  }

  async function toggle(w: Webhook) {
    await fetch(`/api/webhooks/${w.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !w.active }) });
    setWebhooks(webhooks.map((x) => (x.id === w.id ? { ...x, active: !w.active } : x)));
  }

  async function del(w: Webhook) {
    if (!confirm(`Xoá webhook "${w.name}"? Delivery history cũng bị xoá.`)) return;
    await fetch(`/api/webhooks/${w.id}`, { method: 'DELETE' });
    setWebhooks(webhooks.filter((x) => x.id !== w.id));
    router.refresh();
  }

  async function test(w: Webhook) {
    setBusy(true);
    const res = await fetch(`/api/webhooks/${w.id}/test`, { method: 'POST' });
    setBusy(false);
    const j = await res.json();
    setMsg({ text: res.ok && j.ok ? `Test OK (${j.status})` : `Test FAILED: ${j.error || j.status}`, ok: res.ok && j.ok });
    router.refresh();
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => setMsg({ text: 'Copied', ok: true }));
  }

  return (
    <>
      {revealSecret && (
        <div className="card p-5 mb-4" style={{ borderColor: 'var(--badge-good-bg)', background: 'var(--status-good-bg)' }}>
          <div className="font-semibold text-sm mb-2" style={{ color: 'var(--data-pos)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="check" size={13} /> Webhook secret (dùng để verify HMAC ở server của bạn)</div>
          <div className="flex gap-2">
            <input readOnly value={revealSecret.secret} className="lp-input font-mono" style={{ fontSize: 12 }} onFocus={(e) => e.currentTarget.select()} />
            <button className="lp-btn lp-btn-primary" onClick={() => copy(revealSecret.secret)}>Copy</button>
            <button className="lp-btn" onClick={() => setRevealSecret(null)}>OK</button>
          </div>
        </div>
      )}

      <div className="card p-5 mb-4">
        <h2 className="font-semibold mb-3">Thêm webhook</h2>
        <div className="grid grid-cols-3 gap-2 mb-3">
          <input className="lp-input" placeholder="Name (vd 'Slack notify')" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="lp-input col-span-2" placeholder="https://hooks.slack.com/services/..." value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
        </div>
        <div className="text-xs muted mb-2">Events subscribe:</div>
        <div className="flex gap-3 flex-wrap mb-3">
          {EVENTS.map((e) => (
            <label key={e} className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input type="checkbox" className="lp-checkbox" checked={form.events.includes(e)} onChange={() => setForm({ ...form, events: form.events.includes(e) ? form.events.filter((x) => x !== e) : [...form.events, e] })} />
              <code>{e}</code>
            </label>
          ))}
        </div>
        <button className="lp-btn lp-btn-primary" onClick={create} disabled={busy}>Tạo webhook</button>
        {msg && <span className="text-xs ml-3" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
      </div>

      <div className="card overflow-hidden mb-4">
        <table className="lp-table">
          <thead><tr><th>Name</th><th>URL</th><th>Events</th><th>Active</th><th>Sent</th><th>Failed</th><th>Last</th><th>Actions</th></tr></thead>
          <tbody>
            {webhooks.map((w) => {
              const events = JSON.parse(w.events || '[]') as string[];
              return (
                <tr key={w.id}>
                  <td className="font-medium">{w.name}</td>
                  <td className="font-mono text-xs muted" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.url}</td>
                  <td className="text-xs">{events.join(' · ')}</td>
                  <td><span className="text-xs font-semibold" style={{ color: w.active ? 'var(--badge-good-bg)' : 'var(--text-secondary)' }}>{w.active ? 'ON' : 'OFF'}</span></td>
                  <td className="font-mono text-xs">{w.totalSent}</td>
                  <td className="font-mono text-xs" style={{ color: w.totalFailed > 0 ? 'var(--badge-bad-bg)' : undefined }}>{w.totalFailed}</td>
                  <td className="text-xs muted">{w.lastDeliveryAt ? `${relTime(w.lastDeliveryAt)}${w.lastStatus ? ' · ' + w.lastStatus : ''}` : '—'}</td>
                  <td>
                    <div className="flex gap-1">
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => test(w)} disabled={busy}>Test</button>
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }} onClick={() => toggle(w)}>{w.active ? 'Disable' : 'Enable'}</button>
                      <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => del(w)}>Xoá</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {webhooks.length === 0 && <tr><td colSpan={8} className="text-center muted py-8">Chưa có webhook.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border-decorative)' }}>Recent deliveries (30 gần nhất)</div>
        <table className="lp-table">
          <thead><tr><th>When</th><th>Webhook</th><th>Event</th><th>Status</th><th>HTTP</th><th>Attempts</th><th>Error / body</th></tr></thead>
          <tbody>
            {recentDeliveries.map((d) => (
              <tr key={d.id}>
                <td className="text-xs muted">{relTime(d.deliveredAt)}</td>
                <td className="font-medium">{d.webhook.name}</td>
                <td className="font-mono text-xs">{d.event}</td>
                <td><span className="text-xs font-semibold" style={{ color: d.status === 'OK' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{d.status}</span></td>
                <td className="font-mono text-xs">{d.httpStatus || '—'}</td>
                <td className="text-center font-mono text-xs">{d.attempts}</td>
                <td className="text-xs muted" style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.errorMessage || d.responseBody || '—'}</td>
              </tr>
            ))}
            {recentDeliveries.length === 0 && <tr><td colSpan={7} className="text-center muted py-6">Chưa có delivery.</td></tr>}
          </tbody>
        </table>
      </div>

      <details className="card p-5 mt-6 text-sm">
        <summary className="font-semibold cursor-pointer">Xác thực chữ ký HMAC ở endpoint của bạn (Node.js)</summary>
        <pre className="card-soft p-3 font-mono text-xs mt-2" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{`import { createHmac } from 'crypto';

function verify(secret, headers, rawBody) {
  const sigHeader = headers['x-lucky-signature'];
  const timestamp = Number(headers['x-lucky-timestamp']);
  const [_, sig] = sigHeader.match(/v1=([0-9a-f]+)/) || [];
  const expected = createHmac('sha256', secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest('hex');
  if (sig !== expected) throw new Error('bad signature');
  if (Math.abs(Date.now()/1000 - timestamp) > 300) throw new Error('replay');
  return true;
}`}</pre>
      </details>
    </>
  );
}
