'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useEventStream } from './useEventStream';

export default function LiveIndicator() {
  const router = useRouter();
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [count, setCount] = useState(0);

  useEventStream((e) => {
    if (e.type === 'sync-received') {
      setLastSync(new Date().toLocaleTimeString('vi-VN'));
      setCount((c) => c + 1);
    }
    if (e.type === 'alert-created') {
      setCount((c) => c + 1);
    }
  });

  // K-DASH-V2-SHELL · D371 spec §app-bar §3 · Live pill (emerald bg + dot).
  return (
    <button
      onClick={() => router.refresh()}
      className="dv2-live-btn"
      style={{
        height: 32, padding: '0 12px', fontSize: 11,
        display: 'inline-flex', alignItems: 'center', gap: 6,
        background: 'var(--dv2-live-bg)', border: '1px solid var(--dv2-live-border)',
        borderRadius: 999, color: 'var(--dv2-live-fg)',
        cursor: 'pointer', fontFamily: 'inherit',
        transition: 'background 0.15s',
      }}
      title="Click để refresh dữ liệu mới nhất"
    >
      <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: 999, background: 'var(--dv2-live-dot)' }} />
      <span style={{ fontWeight: 600 }}>Live</span>
      {count > 0 && <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--dv2-fg-mute-2)' }}>· {count} events {lastSync && `· ${lastSync}`}</span>}
    </button>
  );
}
