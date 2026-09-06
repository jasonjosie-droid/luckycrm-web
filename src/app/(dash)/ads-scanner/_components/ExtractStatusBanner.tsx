// K-ADS-SCANNER-UX-EXTRACT · CP-6 · C5 workspace singleton banner.
//
// Polls /api/ads-scanner/extract-status on mount + every 5s while active.
// Delegates rendering to O8 generic BatchStatusBanner.

'use client';

import { useEffect, useState } from 'react';
import { BatchStatusBanner } from '@/components/batch/BatchStatusBanner';

type ActiveJob = {
  userId: number;
  userName: string | null;
  startedAt: string;
  model: string;
  total: number;
  done: number;
  ok: number;
  error: number;
  unextractable: number;
  costUsd: number;
  isSelf: boolean;
};

export function ExtractStatusBanner({ onDismissed }: { onDismissed?: () => void }) {
  const [active, setActive] = useState<ActiveJob | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const res = await fetch('/api/ads-scanner/extract-status', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json() as { ok?: boolean; active?: ActiveJob | null };
        if (cancelled) return;
        setActive(data.active ?? null);
        if (!data.active && onDismissed) onDismissed();
      } catch { /* silent */ }
    }
    void poll();
    const t = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(t); };
  }, [onDismissed]);

  if (!active) return null;

  async function stop() {
    try {
      await fetch('/api/ads-scanner/extract-status', { method: 'DELETE' });
      setActive(null);
    } catch { /* silent */ }
  }

  return (
    <BatchStatusBanner
      operationName="Extract All"
      currentUserName={active.userName}
      isSelf={active.isSelf}
      done={active.done}
      total={active.total}
      canCancel={active.isSelf}
      onCancel={stop}
      extra={<>· model {active.model} · cost ${active.costUsd.toFixed(4)}</>}
    />
  );
}
