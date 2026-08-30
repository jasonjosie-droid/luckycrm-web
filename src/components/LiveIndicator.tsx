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

  return (
    <button
      onClick={() => router.refresh()}
      className="lp-btn"
      style={{ height: 28, padding: '0 10px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 6 }}
      title="Click để refresh dữ liệu mới nhất"
    >
      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 999, background: 'var(--badge-good-bg)', boxShadow: '0 0 0 0 var(--data-pos)', animation: 'pulse-live 2s infinite' }} />
      <span>Live</span>
      {count > 0 && <span className="font-mono muted">· {count} events {lastSync && `· ${lastSync}`}</span>}
      {/* K5b V8 · alpha ramp via color-mix (60% start · transparent mid+end) · semantic --data-pos */}
      <style>{`@keyframes pulse-live { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--data-pos) 60%, transparent) } 70% { box-shadow: 0 0 0 6px transparent } 100% { box-shadow: 0 0 0 0 transparent } }`}</style>
    </button>
  );
}
