// K-ADS-SCANNER-UX-EXTRACT · CP-6 · D361 STAFF request grant button (preview state).
//
// STAFF-only trigger. POST /api/ai/keys/request { provider: 'gemini' } → creates PENDING
// AiKeyRequest + fires Alert kind='ai_key_request' to LEADER/FOUNDER in workspace.
// If PENDING already exists → button reflects "Đã yêu cầu (chờ Leader duyệt)".

'use client';

import { useEffect, useState } from 'react';

type ProbeResponse = {
  ok?: boolean;
  available?: boolean;
  pendingRequest?: { id: number; createdAt: string } | null;
};

export type GrantRequestButtonProps = {
  provider?: 'gemini' | 'claude' | 'openai';
  onRequested?: () => void;
};

export function GrantRequestButton({ provider = 'gemini', onRequested }: GrantRequestButtonProps) {
  const [pending, setPending] = useState<null | boolean>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/ai/keys/probe?provider=${encodeURIComponent(provider)}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json() as ProbeResponse;
        if (cancelled) return;
        setPending(!!data.pendingRequest);
      } catch { /* silent */ }
    })();
    return () => { cancelled = true; };
  }, [provider]);

  async function request() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/keys/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider }),
      });
      const data = await res.json().catch(() => ({} as { ok?: boolean; error?: string }));
      if (!res.ok || !data.ok) {
        setError(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
        return;
      }
      setPending(true);
      onRequested?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const label = pending === true
    ? 'Đã yêu cầu (chờ Leader duyệt)'
    : busy
      ? 'Đang gửi yêu cầu…'
      : `Yêu cầu Leader/Founder cấp key ${provider}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
      <button
        type="button"
        onClick={request}
        disabled={busy || pending === true}
        style={{
          padding: 'var(--sp-2) var(--sp-4)',
          fontSize: 12,
          background: pending === true ? 'var(--surface-sunken)' : 'var(--action-primary-bg)',
          color: pending === true ? 'var(--text-secondary)' : 'var(--action-primary-fg)',
          border: '1px solid ' + (pending === true ? 'var(--border-decorative)' : 'var(--action-primary-bg)'),
          borderRadius: 4,
          cursor: busy || pending === true ? 'not-allowed' : 'pointer',
        }}
      >{label}</button>
      {error && <div role="alert" style={{ fontSize: 11, color: 'var(--status-bad-fg)' }}>{error}</div>}
    </div>
  );
}
