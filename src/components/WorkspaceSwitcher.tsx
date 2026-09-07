'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { useRouter } from 'next/navigation';

// L2 fix (2026-08-03): basic a11y — aria-haspopup/expanded + Escape close.
// Full keyboard nav (arrow keys, focus trap) deferred; screen readers + Escape
// give the minimum accessible experience for keyboard-only users.

type Membership = { role: string; isDefault: boolean; workspace: { id: number; slug: string; name: string } };

export default function WorkspaceSwitcher({ activeId, activeName, activeRole }: { activeId: number | null; activeName: string | null; activeRole?: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Membership[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || items.length > 0) return;
    fetch('/api/workspaces').then((r) => r.json()).then((j) => { if (j.ok) setItems(j.memberships || []); }).catch(() => {});
  }, [open, items.length]);

  // L2: Escape closes the dropdown when open.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function switchTo(id: number) {
    if (id === activeId) { setOpen(false); return; }
    setBusy(true);
    const res = await fetch('/api/workspaces/switch', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspaceId: id }),
    });
    setBusy(false);
    if (res.ok) { setOpen(false); router.refresh(); window.location.reload(); }
  }

  if (!activeId) {
    return (
      <button className="lp-btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }} onClick={() => router.push('/workspaces')}>
        Setup workspace
      </button>
    );
  }

  // K-DASH-V2-SHELL · D371 spec §app-bar §3 · workspace pill (tokens declared in globals.css).
  return (
    <div style={{ position: 'relative' }}>
      <button
        className="dv2-workspace-btn"
        style={{
          height: 34, padding: '0 10px 0 12px', fontSize: 12,
          display: 'inline-flex', alignItems: 'center', gap: 8,
          background: 'var(--dv2-surface)', border: '1px solid var(--dv2-border)', borderRadius: 999,
          color: 'var(--dv2-fg-strong)', fontWeight: 600, cursor: 'pointer',
          transition: 'border 0.15s, box-shadow 0.15s, background 0.15s',
          fontFamily: 'inherit',
        }}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Switch workspace (current: ${activeName})`}
      >
        <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 999, background: 'var(--dv2-live-dot)', boxShadow: '0 0 0 3px var(--dv2-ring-emerald)', flexShrink: 0 }} />
        <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--dv2-fg-strong)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeName}</span>
        {/* K-DASH-V2-HF-α (Jason phán · Issue 1): add role tier + inset 1px separator per spec line 39. */}
        {activeRole && (
          <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--dv2-fg-mute-3)', borderLeft: '1px solid var(--dv2-border)', paddingLeft: 8 }}>
            {activeRole.charAt(0).toUpperCase() + activeRole.slice(1).toLowerCase()}
          </span>
        )}
        <span style={{ display: 'inline-flex', color: 'var(--dv2-fg-mute-3)' }}><Icon name="unfold_more" size={14} /></span>
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 50 }} />
          <div className="card" role="menu" aria-label="Workspace switcher" style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: 260, zIndex: 51, boxShadow: 'var(--shadow-panel)' }}>
            <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-decorative)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)', fontWeight: 700 }}>Workspaces ({items.length})</div>
            <div style={{ maxHeight: 320, overflowY: 'auto' }}>
              {items.map((m) => (
                <button key={m.workspace.id} onClick={() => switchTo(m.workspace.id)} disabled={busy}
                  role="menuitem"
                  aria-current={m.workspace.id === activeId ? 'true' : undefined}
                  style={{ width: '100%', textAlign: 'left', padding: '10px 14px', border: 0, background: m.workspace.id === activeId ? 'var(--surface)' : 'transparent', color: 'var(--ink)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: m.workspace.id === activeId ? 'var(--data-pos)' : 'var(--border-decorative)', flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: m.workspace.id === activeId ? 600 : 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.workspace.name}</div>
                    <div className="muted text-xs">{m.role}{m.isDefault ? ' · default' : ''}</div>
                  </div>
                </button>
              ))}
              {items.length === 0 && (
                <div role="status" style={{ padding: '14px 14px', fontSize: 12, color: 'var(--muted)' }}>
                  Bạn chưa là member workspace nào. Bấm <strong>Setup workspace</strong> ở dưới để tạo mới, hoặc liên hệ Founder để nhận invite.
                </div>
              )}
            </div>
            <div style={{ padding: '8px 14px', borderTop: '1px solid var(--border-decorative)' }}>
              <button className="text-xs hover:underline muted" onClick={() => { setOpen(false); router.push('/workspaces'); }}>{items.length === 0 ? 'Setup workspace →' : 'Manage workspaces →'}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
