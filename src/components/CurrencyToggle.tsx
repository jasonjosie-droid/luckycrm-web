'use client';

// AU3 (2026-08-02) · Currency mode toggle button — Native / USD.
// Segmented control placed in AppBar. Persists via useCurrencyMode context.

import { useCurrencyMode, type CurrencyMode } from '@/lib/currency-mode';

export default function CurrencyToggle() {
  const { mode, setMode, hydrated } = useCurrencyMode();

  // Before hydration, render disabled placeholder to avoid layout shift + wrong state flash.
  const opts: Array<{ v: CurrencyMode; label: string; title: string }> = [
    { v: 'native', label: 'Native', title: 'Hiển thị theo currency gốc account (KRW, USD, VND, ...)' },
    { v: 'usd',    label: 'USD',    title: 'Hiển thị theo USD (Wise rate frozen tại sync time — cross-currency comparable)' },
  ];

  // K-DASH-V2-SHELL · D371 spec §app-bar §3 · Native/USD segmented pill.
  return (
    <div
      className="inline-flex items-center box-border"
      style={{ background: 'var(--dv2-surface-hover)', padding: 2, height: 32, borderRadius: 8 }}
      title="Chuyển đổi hiển thị Native / USD (dashboard, accounts, detail)"
    >
      {opts.map((o) => {
        const active = hydrated && mode === o.v;
        return (
          <button
            key={o.v}
            type="button"
            onClick={() => setMode(o.v)}
            title={o.title}
            disabled={!hydrated}
            style={{
              fontSize: 11,
              padding: '0 10px',
              height: '100%',
              background: active ? 'var(--dv2-surface)' : 'transparent',
              color: active ? 'var(--dv2-fg-strong)' : 'var(--dv2-fg-mute-2)',
              border: 0,
              borderRadius: 6,
              cursor: hydrated ? 'pointer' : 'wait',
              fontWeight: active ? 600 : 400,
              boxShadow: active ? 'var(--dv2-shadow-toggle)' : 'none',
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
