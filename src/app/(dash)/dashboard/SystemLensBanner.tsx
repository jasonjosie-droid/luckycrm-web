'use client';

// Dashboard V1 · Phase C · SYSTEM cross-workspace lens reminder.
// Only rendered when session.role='SYSTEM' AND viewMode='all' (per DashboardV1Client).
// Purpose: visual reminder to Jason before screenshot / screen-share leaks
// cross-tenant data. Regular users NEVER see this banner (would leak the
// existence of SYSTEM role — see [[reference_obfuscation_glossary]]).

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function SystemLensBanner({ workspaceCount }: { workspaceCount: number }) {
  const router = useRouter();
  const [switching, setSwitching] = useState(false);

  async function switchToMine() {
    setSwitching(true);
    try {
      await fetch('/api/settings/view-mode', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: 'mine' }),
      });
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className="bg-status-bad-bg border-b border-status-bad-line text-status-bad-fg text-xs px-4 py-1.5 flex flex-wrap items-center gap-2"
    >
      <span aria-hidden className="inline-block w-2 h-2 rounded-full bg-badge-bad" />
      <span className="font-semibold uppercase tracking-wide">Cross-workspace lens</span>
      <span className="opacity-80">· {workspaceCount} CID across workspaces · session logged</span>
      <button
        type="button"
        onClick={switchToMine}
        disabled={switching}
        className="ml-auto underline min-h-[28px] px-2 hover:no-underline disabled:opacity-50"
      >
        {switching ? 'Switching…' : 'Switch to my workspace'}
      </button>
    </div>
  );
}
