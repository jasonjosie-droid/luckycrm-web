'use client';

import { useState } from 'react';

// Segmented data-lens control. Only rendered for an elevated session (AppBar gates it).
const MODES: { key: string; label: string; hint: string }[] = [
  { key: 'mine', label: 'My data', hint: 'Root workspace only' },
  { key: 'all', label: 'All', hint: 'Every workspace' },
  { key: 'pool', label: 'Pool', hint: 'Unclaimed accounts' },
];

export default function ViewModeSwitcher({ mode }: { mode: string }) {
  const [busy, setBusy] = useState(false);

  async function set(m: string) {
    if (m === mode || busy) return;
    setBusy(true);
    const r = await fetch('/api/settings/view-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: m }),
    }).catch(() => null);
    if (r && r.ok) window.location.reload();
    else setBusy(false);
  }

  return (
    <div
      role="group"
      aria-label="Data lens"
      style={{
        display: 'inline-flex', alignItems: 'center', height: 28,
        border: '1px solid var(--border-decorative)', borderRadius: 8, overflow: 'hidden',
        background: 'var(--surface-panel)', opacity: busy ? 0.6 : 1,
      }}
    >
      {MODES.map((m, i) => {
        const active = m.key === mode;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => set(m.key)}
            disabled={busy}
            title={m.hint}
            style={{
              height: '100%', padding: '0 10px', fontSize: 11, fontWeight: active ? 700 : 500,
              border: 0, borderLeft: i === 0 ? 0 : '1px solid var(--border-decorative)',
              background: active ? 'var(--ink)' : 'transparent',
              color: active ? 'var(--surface-panel)' : 'var(--muted)',
              cursor: busy ? 'default' : 'pointer', whiteSpace: 'nowrap',
            }}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}
