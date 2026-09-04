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
    <div style={{ padding: 'var(--sp-7)', maxWidth: 900, margin: '0 auto' }}>
      <h1 style={{ fontSize: 'var(--type-2xl)', marginBottom: 'var(--sp-3)', display: "inline-flex", alignItems: "center", gap: 'var(--sp-2b)' }}><Icon name="lock" size={20} /> Crawler Tokens</h1>
      <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--sp-7)' }}>Thêm token cho platform crawler cần đăng nhập.</p>

      <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr 200px 100px', gap: 'var(--sp-3)', alignItems: 'end', padding: 'var(--sp-4)', background: 'var(--surface-raised)', marginBottom: 'var(--sp-6)' }}>
        <label>Platform
          <select value={platform} onChange={(e) => setPlatform(e.target.value)} style={{ width: '100%', padding: 'var(--sp-2b)' }}>
            {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>Token (paste raw hoặc "Bearer xxx")
          <input value={token} onChange={(e) => setToken(e.target.value)} style={{ width: '100%', padding: 'var(--sp-2b)', fontFamily: 'monospace', fontSize: 12 }} placeholder="eyJhbGciOi..." />
        </label>
        <label>Label
          <input value={label} onChange={(e) => setLabel(e.target.value)} style={{ width: '100%', padding: 'var(--sp-2b)' }} placeholder="Ví dụ: Session Jason 08/2026" />
        </label>
        <button onClick={add} disabled={!token.trim()} style={{ padding: 'var(--sp-3)', background: 'var(--action-primary-bg)', color: 'white', border: 0, cursor: 'pointer' }}>+ Add</button>
      </div>

      <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr style={{ background: 'var(--surface-raised)' }}>
            <th style={{ padding: 'var(--sp-3)', textAlign: 'left' }}>Platform</th>
            <th style={{ padding: 'var(--sp-3)', textAlign: 'left' }}>Preview</th>
            <th style={{ padding: 'var(--sp-3)', textAlign: 'left' }}>Label</th>
            <th style={{ padding: 'var(--sp-3)', textAlign: 'left' }}>Active</th>
            <th style={{ padding: 'var(--sp-3)', textAlign: 'left' }}>Added</th>
            <th style={{ padding: 'var(--sp-3)' }}></th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((t) => (
            <tr key={t.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
              <td style={{ padding: 'var(--sp-3)', fontWeight: 600 }}>{t.platform}</td>
              <td style={{ padding: 'var(--sp-3)', fontFamily: 'monospace' }}>{t.preview}</td>
              <td style={{ padding: 'var(--sp-3)', color: 'var(--text-secondary)' }}>{t.label || '—'}</td>
              <td style={{ padding: 'var(--sp-3)' }}>
                <input type="checkbox" className="lp-checkbox" checked={t.active} onChange={(e) => toggle(t.id, e.target.checked)} />
              </td>
              <td style={{ padding: 'var(--sp-3)', fontSize: 12, color: 'var(--text-secondary)' }}>{new Date(t.createdAt).toLocaleString()}</td>
              <td style={{ padding: 'var(--sp-3)' }}>
                <button onClick={() => del(t.id)} style={{ background: 'var(--badge-bad-bg)', color: 'var(--text-on-solid)', border: 0, padding: 'var(--sp-2) var(--sp-3)', cursor: 'pointer' }}><Icon name="delete" size={12} /></button>
              </td>
            </tr>
          ))}
          {!tokens.length && <tr><td colSpan={6} style={{ padding: 'var(--sp-6)', textAlign: 'center', color: 'var(--text-secondary)' }}>Chưa có token nào</td></tr>}
        </tbody>
      </table>

      <div style={{ marginTop: 'var(--sp-7)', padding: 'var(--sp-4)', background: 'var(--action-quiet-bg)', border: '1px solid var(--action-primary-bg-hover)', fontSize: 13 }}>
        <b>Lấy UpPromote token:</b> liên hệ admin để lấy token đã cấp.
      </div>
    </div>
  );
}
