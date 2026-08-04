'use client';

// Analytics Hub · Phase B · Export button — POSTs to /api/analytics-hub/export
// and triggers a browser download. Rate limit + row cap + column mask enforced
// server-side. UI only handles the user-facing pending state and error toast.

import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';

export default function ExportButton() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parts = pathname.split('/').filter(Boolean);
  const tabSlug = parts.length >= 2 && parts[0] === 'analytics-hub' ? parts[1] : parts[0] ?? 'unknown';

  async function onClick() {
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const res = await fetch('/api/analytics-hub/export', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tab: tabSlug,
          filters: Object.fromEntries(search.entries()),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error ?? `HTTP ${res.status}`);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const cd = res.headers.get('content-disposition') ?? '';
      const m = /filename="([^"]+)"/.exec(cd);
      a.download = m ? m[1] : `analytics-hub-${tabSlug}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      {error ? (
        <span className="text-xs text-rose-600" role="alert">
          {error === 'rate_limit' ? 'Đã đạt 10 export/giờ' : error === 'too_many_rows' ? '> 10k rows · narrow filter' : `Lỗi: ${error}`}
        </span>
      ) : null}
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-label={`Export ${tabSlug} to XLSX`}
        className="min-h-[44px] md:min-h-[36px] px-3 md:px-4 py-2 text-xs md:text-sm rounded-md border border-dash-border bg-dash-panel text-dash-ink-strong hover:bg-dash-panel-alt focus:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent disabled:opacity-60"
      >
        {pending ? 'Đang xuất…' : 'Xuất XLSX'}
      </button>
    </div>
  );
}
