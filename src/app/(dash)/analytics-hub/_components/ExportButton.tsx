'use client';

// Analytics Hub · Phase A · Export button placeholder.
// D17 · XLSX per tab. Phase A ships the button + disabled state; Phase B
// wires POST /api/analytics-hub/export (rate-limit 10/hour, LIMIT 10000,
// role-based column mask per FIX-G1). Client keeps ephemeral pending
// state and reads current tab slug from usePathname() so Phase B just
// consumes the deep-link params + tab slug.

import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';

export default function ExportButton() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, setPending] = useState(false);

  // Extract tab slug: /analytics-hub/net-profit → "net-profit". Standalone
  // slugs (/strategy-matrix, /cid-risk) also mount ExportButton — Phase B
  // routes them via tab whitelist server-side.
  const parts = pathname.split('/').filter(Boolean);
  const tabSlug = parts.length >= 2 && parts[0] === 'analytics-hub' ? parts[1] : parts[0] ?? 'unknown';

  async function onClick() {
    if (pending) return;
    setPending(true);
    try {
      // Phase B wires the fetch. Phase A placeholder: log intent only.
      // eslint-disable-next-line no-console
      console.info('[analytics-hub/export] deferred to Phase B', {
        tab: tabSlug,
        filters: Object.fromEntries(search.entries()),
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-label={`Export ${tabSlug} to XLSX`}
      className="min-h-[44px] md:min-h-[36px] px-3 md:px-4 py-2 text-xs md:text-sm rounded-md border border-dash-border bg-dash-panel text-dash-ink-strong hover:bg-dash-panel-alt focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent disabled:opacity-60"
    >
      {pending ? 'Đang xuất…' : 'Xuất XLSX'}
    </button>
  );
}
