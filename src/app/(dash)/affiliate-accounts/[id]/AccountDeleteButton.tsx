// K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15 · -5e Fix #3
// Detail-hero `[Xóa]` button · confirm modal · DELETE + redirect.

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MSIcon } from '@/components/shell/icons';

export function AccountDeleteButton({
  accountId,
  personaLabel,
}: {
  accountId: number;
  personaLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/affiliate-accounts/${accountId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) {
        setError(j?.error ?? `HTTP ${res.status}`);
        return;
      }
      router.push('/affiliate-accounts');
      router.refresh();
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        className="aac-btn aac-btn-danger"
        onClick={() => setOpen(true)}
      >
        <MSIcon name="delete" size={16} /> Xóa
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={() => !busy && setOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--aac-surface)',
          borderRadius: 'var(--aac-radius-lg)',
          padding: '24px 24px 20px',
          maxWidth: 440,
          width: '90%',
          border: '1px solid var(--aac-line)',
        }}
      >
        <h3 style={{
          margin: '0 0 8px',
          fontSize: 'var(--aac-fs-16)',
          fontWeight: 'var(--aac-weight-brand)',
          color: 'var(--aac-danger)',
        }}>
          Xóa network account?
        </h3>
        <p style={{
          margin: '0 0 16px',
          fontSize: 'var(--aac-fs-13)',
          color: 'var(--aac-ink-2)',
          lineHeight: 1.5,
        }}>
          Bạn sắp xóa <strong>{personaLabel}</strong>. Thao tác này xóa cả participation liên kết + password vault. Không đảo được. Bạn chắc chưa?
        </p>
        {error ? (
          <div style={{ color: 'var(--aac-danger)', fontSize: 12, marginBottom: 12 }}>{error}</div>
        ) : null}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="aac-btn aac-btn-line"
            onClick={() => setOpen(false)}
            disabled={busy}
          >
            Huỷ
          </button>
          <button
            type="button"
            className="aac-btn aac-btn-danger"
            onClick={confirmDelete}
            disabled={busy}
          >
            {busy ? 'Đang xóa…' : 'Xóa vĩnh viễn'}
          </button>
        </div>
      </div>
    </div>
  );
}
