'use client';

// Dashboard V1 · Phase C · Page-view analytics beacon (P22).
// Fires once per mount → POST /api/audit/log { action: 'dashboard.view' }.
// Route enforces session + whitelist + rate-limit (see /api/audit/log).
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
      /* silent — telemetry beacon, never surface failure */
    });
    return () => controller.abort();
  }, [action]);
  return null;
}
