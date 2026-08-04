'use client';

// Analytics Hub · Phase B · Page-view beacon per tab (FIX-P5).
// Fires once per mount → POST /api/audit/log { action }.
// Silent-fails on any error — telemetry never blocks UX.

import { useEffect } from 'react';

export default function TrackPageView({ action }: { action: string }) {
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/audit/log', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
      signal: controller.signal,
      keepalive: true,
    }).catch(() => {
      /* silent — telemetry beacon */
    });
    return () => controller.abort();
  }, [action]);
  return null;
}
