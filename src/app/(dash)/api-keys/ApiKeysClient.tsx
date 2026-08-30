'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { relTime } from '@/lib/format';
import { Icon } from '@/components/shell/icons';

type KeyRow = { id: number; name: string; prefix: string; scopes: string; status: string; lastUsedAt: string | Date | null; lastUsedIp: string | null; expiresAt: string | Date | null; createdAt: string | Date };

const SCOPES = ['accounts:read', 'accounts:write', 'campaigns:read', 'alerts:read', 'alerts:write', 'notifications:read', 'webhooks:manage', '*'];

export default function ApiKeysClient({ initial }: { initial: KeyRow[] }) {
  const router = useRouter();
  const [keys, setKeys] = useState(initial);
  const [form, setForm] = useState<{ name: string; scopes: string[]; expiresInDays: string }>({ name: '', scopes: ['*'], expiresInDays: '' });
  const [reveal, setReveal] = useState<{ prefix: string; key: string } | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  async function create() {
    if (!form.name) { setMsg({ text: 'Thiếu name', ok: false }); return; }
    const res = await fetch('/api/api-keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: form.name, scopes: form.scopes, expiresInDays: form.expiresInDays ? Number(form.expiresInDays) : null }),
    });
    const j = await res.json();
    if (res.ok) {
      setReveal({ prefix: j.prefix, key: j.key });
      setForm({ name: '', scopes: ['*'], expiresInDays: '' });
      setMsg(null);
      router.refresh();
    } else setMsg({ text: j.error || 'Lỗi', ok: false });
  }

  async function revoke(id: number) {
    if (!confirm('Revoke key này? Integration đang dùng sẽ 401 ngay lập tức.')) return;
    await fetch(`/api/api-keys/${id}`, { method: 'DELETE' });
    setKeys(keys.map((k) => (k.id === id ? { ...k, status: 'REVOKED' } : k)));
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text).then(() => setMsg({ text: 'Copied!', ok: true }));
  }

  const toggleScope = (s: string) => setForm({ ...form, scopes: form.scopes.includes(s) ? form.scopes.filter((x) => x !== s) : [...form.scopes, s] });

  return (
    <>
      {reveal && (
        <div className="card p-5 mb-4" style={{ borderColor: 'var(--badge-good-bg)', background: 'var(--status-good-bg)' }}>
          <div className="font-semibold text-sm mb-1" style={{ color: 'var(--data-pos)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="check" size={13} /> Key mới tạo — copy ngay, hệ thống KHÔNG hiện lại</div>
          <div className="font-mono text-xs muted mb-2">{reveal.prefix}…</div>
          <div className="flex gap-2 items-center">
            <input readOnly value={reveal.key} className="lp-input font-mono" style={{ fontSize: 12 }} onFocus={(e) => e.currentTarget.select()} />
            <button className="lp-btn lp-btn-primary" onClick={() => copy(reveal.key)}>Copy</button>
            <button className="lp-btn" onClick={() => setReveal(null)}>Đã lưu</button>
          </div>
        </div>
      )}

      <div className="card p-5 mb-4">
        <h2 className="font-semibold mb-3">Tạo API key</h2>
        <div className="grid grid-cols-3 gap-2 mb-3">
          <input className="lp-input" placeholder="Name (vd 'Zapier integration')" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="lp-input" type="number" placeholder="Expires in days (blank = never)" value={form.expiresInDays} onChange={(e) => setForm({ ...form, expiresInDays: e.target.value })} />
          <button className="lp-btn lp-btn-primary" onClick={create}>Tạo key</button>
        </div>
        <div className="text-xs muted mb-2">Scopes:</div>
        <div className="flex gap-2 flex-wrap">
          {SCOPES.map((s) => (
            <label key={s} className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input type="checkbox" className="lp-checkbox" checked={form.scopes.includes(s)} onChange={() => toggleScope(s)} />
              <code>{s}</code>
            </label>
          ))}
        </div>
        {msg && <div className="text-xs mt-2" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</div>}
      </div>

      <div className="card overflow-hidden">
        <table className="lp-table">
          <thead><tr><th>Name</th><th>Prefix</th><th>Scopes</th><th>Status</th><th>Last used</th><th>Expires</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>
            {keys.map((k) => {
              const scopes = JSON.parse(k.scopes || '[]') as string[];
              return (
                <tr key={k.id} style={k.status === 'ACTIVE' ? undefined : { opacity: 0.5 }}>
                  <td className="font-medium">{k.name}</td>
                  <td className="font-mono text-xs">{k.prefix}…</td>
                  <td className="text-xs">{scopes.join(' · ')}</td>
                  <td><span className="text-xs font-semibold" style={{ color: k.status === 'ACTIVE' ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{k.status}</span></td>
                  <td className="text-xs muted">{k.lastUsedAt ? `${relTime(k.lastUsedAt)}${k.lastUsedIp ? ' · ' + k.lastUsedIp : ''}` : 'never'}</td>
                  <td className="text-xs">{k.expiresAt ? new Date(k.expiresAt).toLocaleDateString('vi-VN') : 'never'}</td>
                  <td className="text-xs muted">{new Date(k.createdAt).toLocaleDateString('vi-VN')}</td>
                  <td>
                    {k.status === 'ACTIVE' && <button className="lp-btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--data-neg)' }} onClick={() => revoke(k.id)}>Revoke</button>}
                  </td>
                </tr>
              );
            })}
            {keys.length === 0 && <tr><td colSpan={8} className="text-center muted py-8">Chưa có API key.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card p-5 mt-6 text-sm">
        <h3 className="font-semibold mb-2">Cách dùng</h3>
        <pre className="card-soft p-3 font-mono text-xs" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{`curl -H "Authorization: Bearer lp_live_YOUR_KEY" \\
  ${typeof window !== 'undefined' ? window.location.origin : 'https://crm.example.com'}/api/v1/accounts?limit=10`}</pre>
        <div className="mt-3 text-xs muted">Public API: <code>/api/v1/health</code> · <code>/api/v1/accounts</code> · <code>/api/v1/accounts/[cid]</code> · <code>/api/v1/campaigns</code> · <code>/api/v1/alerts</code> (GET + POST)</div>
      </div>
    </>
  );
}
