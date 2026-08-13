'use client';

// IA/N4a (2026-08-14) · Nút "Đưa vào blacklist" / "Bỏ blacklist" trên trang
// chi tiết offer. Confirm + reason input inline (không dựng modal riêng).
//
// Gate: chỉ LEADER+ (canWrite = showMoney trong page.tsx). MEMBER không thấy nút.
// PATCH `/api/offers/[id]` với `{ status: 'BLACKLISTED', reason }` (V1 API).

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BLACKLIST_REASON_MIN_LEN, BLACKLIST_REASON_MAX_LEN } from '@/lib/offers/constants';

export function BlacklistButton({
  offerId,
  currentStatus,
  offerName,
}: {
  offerId: number;
  currentStatus: string;
  offerName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isBlacklisted = currentStatus === 'BLACKLISTED';

  async function submitBlacklist() {
    setError(null);
    const trimmed = reason.trim();
    if (trimmed.length < BLACKLIST_REASON_MIN_LEN) {
      setError(`Cần lý do ít nhất ${BLACKLIST_REASON_MIN_LEN} ký tự.`);
      return;
    }
    if (trimmed.length > BLACKLIST_REASON_MAX_LEN) {
      setError(`Lý do không quá ${BLACKLIST_REASON_MAX_LEN} ký tự.`);
      return;
    }
    try {
      const res = await fetch(`/api/offers/${offerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'BLACKLISTED', reason: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.message || data.error || `HTTP ${res.status}`);
        return;
      }
      setOpen(false);
      setReason('');
      startTransition(() => router.refresh());
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function submitUnblacklist() {
    setError(null);
    if (!confirm(`Bỏ blacklist offer "${offerName}"?`)) return;
    try {
      const res = await fetch(`/api/offers/${offerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ACTIVE' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.message || data.error || `HTTP ${res.status}`);
        return;
      }
      startTransition(() => router.refresh());
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (isBlacklisted) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          type="button"
          onClick={submitUnblacklist}
          disabled={pending}
          className="lp-btn text-sm"
          style={{ height: 32, padding: '0 14px' }}
        >
          Bỏ blacklist
        </button>
        {error && <span className="text-xs text-status-bad-fg">{error}</span>}
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="lp-btn text-sm border border-status-bad-line text-status-bad-fg hover:bg-status-bad-bg"
        style={{ height: 32, padding: '0 14px' }}
      >
        Đưa vào blacklist
      </button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2 min-w-[280px]">
      <div className="text-xs text-secondary font-medium">Lý do blacklist (bắt buộc):</div>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={`Ví dụ: fraud domain / chargeback / vi phạm chính sách... (${BLACKLIST_REASON_MIN_LEN}-${BLACKLIST_REASON_MAX_LEN} ký tự)`}
        className="lp-input w-full"
        rows={2}
        maxLength={BLACKLIST_REASON_MAX_LEN}
        autoFocus
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => { setOpen(false); setReason(''); setError(null); }}
          disabled={pending}
          className="lp-btn text-sm"
          style={{ height: 30, padding: '0 12px' }}
        >
          Huỷ
        </button>
        <button
          type="button"
          onClick={submitBlacklist}
          disabled={pending || reason.trim().length < BLACKLIST_REASON_MIN_LEN}
          className="lp-btn text-sm bg-status-bad-bg border-status-bad-line text-status-bad-fg font-semibold"
          style={{ height: 30, padding: '0 14px' }}
        >
          {pending ? 'Đang xử lý…' : 'Xác nhận blacklist'}
        </button>
      </div>
      {error && <span className="text-xs text-status-bad-fg">{error}</span>}
    </div>
  );
}
