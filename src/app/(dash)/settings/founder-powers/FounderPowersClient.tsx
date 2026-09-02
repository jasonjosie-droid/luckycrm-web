'use client';
import { useEffect, useMemo, useState } from 'react';

type Power = { key: string; label: string; danger: boolean; group: string };
type Ws = { id: number; name: string; slug: string; grants: string[] };

export default function FounderPowersClient() {
  const [powers, setPowers] = useState<Power[]>([]);
  const [workspaces, setWorkspaces] = useState<Ws[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetch('/api/admin/founder-powers')
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) { setMsg('unavailable'); return; }
        setPowers(d.powers);
        setWorkspaces(d.workspaces);
      })
      .catch(() => setMsg('load error'))
      .finally(() => setLoading(false));
  }, []);

  // Group powers by their `group` field for readable column headers.
  const grouped = useMemo(() => {
    const map = new Map<string, Power[]>();
    for (const p of powers) {
      const arr = map.get(p.group) ?? [];
      arr.push(p);
      map.set(p.group, arr);
    }
    return Array.from(map.entries());
  }, [powers]);

  async function toggle(ws: Ws, powerKey: string, granted: boolean, danger: boolean) {
    if (granted && danger) {
      const label = powers.find((p) => p.key === powerKey)?.label ?? powerKey;
      if (!confirm(`Grant DANGER power "${label}" cho workspace "${ws.name}"?\n\nFounder sẽ có quyền này ngay lập tức.`)) return;
    }
    const cellId = `${ws.id}:${powerKey}`;
    setPending((p) => new Set(p).add(cellId));
    setMsg('');
    // optimistic
    setWorkspaces((list) => list.map((w) => w.id !== ws.id ? w : {
      ...w,
      grants: granted ? [...new Set([...w.grants, powerKey])] : w.grants.filter((g) => g !== powerKey),
    }));
    const res = await fetch('/api/admin/founder-powers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId: ws.id, powerKey, granted }),
    }).then((r) => r.json()).catch(() => ({ ok: false, error: 'network' }));
    setPending((p) => { const n = new Set(p); n.delete(cellId); return n; });
    if (!res.ok) {
      setMsg('Fail: ' + (res.error || 'failed'));
      setWorkspaces((list) => list.map((w) => w.id !== ws.id ? w : {
        ...w,
        grants: granted ? w.grants.filter((g) => g !== powerKey) : [...new Set([...w.grants, powerKey])],
      }));
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Founder powers</h1>
      <p className="muted text-sm mb-4">
        Default OFF. Grant per-workspace để Founder được thực hiện. System identity bypass toàn bộ.
        Danger power (viền đỏ) yêu cầu confirm.
      </p>
      {msg && <div className="text-sm mb-3">{msg}</div>}
      {loading ? (
        <div className="muted text-sm">Loading…</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="lp-table w-full text-sm" style={{ borderCollapse: 'collapse', minWidth: 900 }}>
            <thead>
              <tr>
                <th className="text-left p-2" style={{ borderBottom: '1px solid var(--border-decorative)', position: 'sticky', left: 0, background: 'var(--surface-panel)' }}>
                  Workspace
                </th>
                {grouped.map(([group, list]) => (
                  <th key={group} colSpan={list.length} className="p-2 text-xs font-bold text-center" style={{ borderBottom: '1px solid var(--border-decorative)', background: 'var(--muted-bg, transparent)' }}>
                    {group}
                  </th>
                ))}
              </tr>
              <tr>
                <th style={{ borderBottom: '1px solid var(--border-decorative)' }}></th>
                {grouped.flatMap(([, list]) => list).map((p) => (
                  <th key={p.key} className="p-2 text-xs font-medium" style={{ borderBottom: '1px solid var(--border-decorative)', whiteSpace: 'nowrap', color: p.danger ? 'var(--badge-bad-bg)' : undefined }} title={p.key}>
                    {p.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {workspaces.map((ws) => (
                <tr key={ws.id}>
                  <td className="p-2" style={{ borderBottom: '1px solid var(--border-decorative)', position: 'sticky', left: 0, background: 'var(--surface-panel)' }}>
                    <div className="font-medium">{ws.name}</div>
                    <div className="text-xs muted font-mono">{ws.slug}</div>
                  </td>
                  {grouped.flatMap(([, list]) => list).map((p) => {
                    const on = ws.grants.includes(p.key);
                    const cellId = `${ws.id}:${p.key}`;
                    return (
                      <td key={p.key} className="p-2 text-center" style={{ borderBottom: '1px solid var(--border-decorative)', background: p.danger && on ? 'rgba(220,38,38,0.08)' : undefined }}>
                        <input
                          type="checkbox"
                          className="lp-checkbox"
                          checked={on}
                          disabled={pending.has(cellId)}
                          onChange={(e) => toggle(ws, p.key, e.target.checked, p.danger)}
                          style={{ width: 16, height: 16, cursor: 'pointer', accentColor: p.danger ? 'var(--badge-bad-bg)' : undefined }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
              {workspaces.length === 0 && (
                <tr><td colSpan={powers.length + 1} className="p-4 text-center muted">No active workspaces.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
