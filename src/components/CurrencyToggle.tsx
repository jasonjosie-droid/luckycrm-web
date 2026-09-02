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

  return (
    <div
      className="inline-flex items-center rounded border overflow-hidden"
      style={{ borderColor: 'var(--border-decorative)', height: 32 }}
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
            className="text-xs px-3"
            style={{
              background: active ? 'var(--ink)' : 'transparent',
              color: active ? 'var(--surface-panel)' : 'var(--muted)',
              border: 0,
              cursor: hydrated ? 'pointer' : 'wait',
              height: '100%',
              fontWeight: active ? 600 : 400,
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
