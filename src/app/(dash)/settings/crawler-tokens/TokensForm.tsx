'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/shell/icons';

type Token = { id: string; platform: string; label: string | null; active: boolean; preview: string; createdAt: string };

const PLATFORMS = ['uppromote'];    // extend khi thêm platform cần auth

export default function TokensForm() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [platform, setPlatform] = useState('uppromote');
  const [token, setToken] = useState('');
  const [label, setLabel] = useState('');

  useEffect(() => { refresh(); }, []);
  async function refresh() {
    const res = await fetch('/api/crawler-tokens');
    const data = await res.json();
    if (data.ok) setTokens(data.tokens);
  }
  async function add() {
    if (!token.trim()) return;
    await fetch('/api/crawler-tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform, token: token.trim(), label: label.trim() || null }),
    });
    setToken(''); setLabel('');
    refresh();
  }
  async function toggle(id: string, active: boolean) {
    await fetch('/api/crawler-tokens', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, active }),
    });
    refresh();
  }
  async function del(id: string) {
    if (!confirm('Xóa token này?')) return;
    await fetch(`/api/crawler-tokens?id=${id}`, { method: 'DELETE' });
    refresh();
  }

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 24, marginBottom: 8, display: "inline-flex", alignItems: "center", gap: 6 }}><Icon name="lock" size={20} /> Crawler Tokens</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>SYSTEM+FOUNDER thêm token authentication cho platform crawler cần auth (UpPromote Bearer). Encrypted AES-256-GCM at rest.</p>

      <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr 200px 100px', gap: 8, alignItems: 'end', padding: 12, background: 'var(--surface-raised)', marginBottom: 20 }}>
        <label>Platform
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} style={{ width: '100%', padding: 6 }}>
            {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>Token (paste raw hoặc "Bearer xxx")
          <input value={token} onChange={(e) => setToken(e.target.value)} style={{ width: '100%', padding: 6, fontFamily: 'monospace', fontSize: 12 }} placeholder="eyJhbGciOi..." />
        </label>
        <label>Label
          <input value={label} onChange={(e) => setLabel(e.target.value)} style={{ width: '100%', padding: 6 }} placeholder="Ví dụ: Session Jason 08/2026" />
        </label>
        <button onClick={add} disabled={!token.trim()} style={{ padding: 8, background: 'var(--action-primary-bg)', color: 'white', border: 0, cursor: 'pointer' }}>+ Add</button>
      </div>

      <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ background: 'var(--surface-raised)' }}>
            <th style={{ padding: 10, textAlign: 'left' }}>Platform</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Preview</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Label</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Active</th>
            <th style={{ padding: 10, textAlign: 'left' }}>Added</th>
            <th style={{ padding: 10 }}></th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((t) => (
            <tr key={t.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              <td style={{ padding: 10, fontWeight: 600 }}>{t.platform}</td>
              <td style={{ padding: 10, fontFamily: 'monospace' }}>{t.preview}</td>
              <td style={{ padding: 10, color: 'var(--text-secondary)' }}>{t.label || '—'}</td>
              <td style={{ padding: 10 }}>
                <input type="checkbox" checked={t.active} onChange={(e) => toggle(t.id, e.target.checked)} />
              </td>
              <td style={{ padding: 10, fontSize: 12, color: 'var(--text-secondary)' }}>{new Date(t.createdAt).toLocaleString()}</td>
              <td style={{ padding: 10 }}>
                <button onClick={() => del(t.id)} style={{ background: 'var(--badge-bad-bg)', color: 'var(--text-on-solid)', border: 0, padding: '4px 8px', cursor: 'pointer' }}><Icon name="delete" size={12} /></button>
              </td>
            </tr>
          ))}
          {!tokens.length && <tr><td colSpan={6} style={{ padding: 20, textAlign: 'center', color: 'var(--text-secondary)' }}>Chưa có token nào</td></tr>}
        </tbody>
      </table>

      <div style={{ marginTop: 24, padding: 12, background: 'var(--action-quiet-bg)', border: '1px solid var(--action-primary-bg-hover)', fontSize: 13 }}>
        <b>Lấy UpPromote token:</b> mở <code>marketplace.uppromote.com</code> → F12 → Network → find request có header <code>Authorization: Bearer eyJ…</code> → paste vào ô trên.
      </div>
    </div>
  );
}
