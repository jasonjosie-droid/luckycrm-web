'use client';
import { useEffect, useState } from 'react';

type Feature = { key: string; label: string };
type Ws = { id: number; name: string; slug: string; grants: string[] };

export default function FeatureAccessClient() {
  const [features, setFeatures] = useState<Feature[]>([]);
  const [workspaces, setWorkspaces] = useState<Ws[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState('');

  useEffect(() => {
    fetch('/api/admin/feature-grants')
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) { setMsg('unavailable'); return; }
        setFeatures(d.features);
        setWorkspaces(d.workspaces);
      })
      .catch(() => setMsg('load error'))
      .finally(() => setLoading(false));
  }, []);

  async function toggle(ws: Ws, featureKey: string, granted: boolean) {
    const cellId = `${ws.id}:${featureKey}`;
    setPending((p) => new Set(p).add(cellId));
    setMsg('');
    // optimistic
    setWorkspaces((list) => list.map((w) => w.id !== ws.id ? w : {
      ...w,
      grants: granted ? [...new Set([...w.grants, featureKey])] : w.grants.filter((g) => g !== featureKey),
    }));
    const res = await fetch('/api/admin/feature-grants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId: ws.id, featureKey, granted }),
    }).then((r) => r.json()).catch(() => ({ ok: false, error: 'network' }));
    setPending((p) => { const n = new Set(p); n.delete(cellId); return n; });
    if (!res.ok) {
      setMsg('Fail: ' + (res.error || 'failed'));
      // revert
      setWorkspaces((list) => list.map((w) => w.id !== ws.id ? w : {
        ...w,
        grants: granted ? w.grants.filter((g) => g !== featureKey) : [...new Set([...w.grants, featureKey])],
      }));
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Feature access</h1>
      <p className="muted text-sm mb-6">
        Gated modules are hidden from every workspace by default. Grant a module to a workspace
        and it appears in that workspace&apos;s navigation.
      </p>
      {msg && <div className="text-sm mb-3">{msg}</div>}
      {loading ? (
        <div className="muted text-sm">Loading…</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="lp-table w-full text-sm" style={{ borderCollapse: 'collapse', minWidth: 640 }}>
            <thead>
              <tr>
                <th className="text-left p-2" style={{ borderBottom: '1px solid var(--border-decorative)', position: 'sticky', left: 0, background: 'var(--surface-panel)' }}>
                  Workspace
                </th>
                {features.map((f) => (
                  <th key={f.key} className="p-2 text-xs font-medium" style={{ borderBottom: '1px solid var(--border-decorative)', whiteSpace: 'nowrap' }}>
                    {f.label}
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
                  {features.map((f) => {
                    const on = ws.grants.includes(f.key);
                    const cellId = `${ws.id}:${f.key}`;
                    return (
                      <td key={f.key} className="p-2 text-center" style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                        <input
                          type="checkbox"
                          className="lp-checkbox"
                          checked={on}
                          disabled={pending.has(cellId)}
                          onChange={(e) => toggle(ws, f.key, e.target.checked)}
                          style={{ width: 16, height: 16, cursor: 'pointer' }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
              {workspaces.length === 0 && (
                <tr><td colSpan={features.length + 1} className="p-4 text-center muted">No active workspaces.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
