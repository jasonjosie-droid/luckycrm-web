'use client';

// IA/N4a (2026-08-14) · Nút "Đưa vào blacklist" / "Bỏ blacklist" cho offer.
// K-AOD-β (2026-09-14 · D398 §STAFF · D429 Q-AOD-06 A) — restyled as a quiet
// red pill and relocated to each STAFF row (per-row visual · offer-level
// action). Inline reason flow preserved verbatim per D429 GUARD (5-mắt landed
// pattern · testarea min/max length gate untouched). Optional `staffName`
// prop drives spec:328 title "Blacklist offer bởi <name>" / A92 prefix so
// title text names the caller, not a target — the offer is one thing.
//
// Gate: LEADER+ (canManageOffer). Call-site renders per-row.
// PATCH `/api/offers/[id]` `{ status: 'BLACKLISTED' | 'ACTIVE', reason? }` —
// L-01 hợp đồng dữ liệu không đổi.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BLACKLIST_REASON_MIN_LEN, BLACKLIST_REASON_MAX_LEN } from '@/lib/offers/constants';

export function BlacklistButton({
  offerId,
  currentStatus,
  offerName,
  staffName,
}: {
  offerId: number;
  currentStatus: string;
  offerName: string;
  /** K-AOD-β · when present, title text reads "Blacklist offer bởi <staffName>"
   *  (spec:328 STAFF row pattern). Omit for non-STAFF contexts. */
  staffName?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const isBlacklisted = currentStatus === 'BLACKLISTED';
  const titleAdd = staffName ? ` bởi ${staffName}` : '';
  const titleAdding = `Blacklist offer${titleAdd}`;
  const titleRemove = `Bỏ blacklist offer "${offerName}"${titleAdd}`;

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
      <span className="aod-staff__action">
        <button
          type="button"
          onClick={submitUnblacklist}
          disabled={pending}
          className="aod-btn-quiet aod-btn-quiet--red"
          title={titleRemove}
          aria-label={titleRemove}
        >
          <span className="aod-btn-quiet__icon" aria-hidden="true">block</span>
          Bỏ blacklist
        </button>
        {error && <span className="aod-staff__msg aod-staff__msg--bad">{error}</span>}
      </span>
    );
  }

  if (!open) {
    return (
      <span className="aod-staff__action">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="aod-btn-quiet aod-btn-quiet--red"
          title={titleAdding}
          aria-label={titleAdding}
        >
          <span className="aod-btn-quiet__icon" aria-hidden="true">block</span>
          Blacklist
        </button>
      </span>
    );
  }

  return (
    <div className="aod-staff__blacklist-form">
      <div className="aod-staff__blacklist-hint">Lý do blacklist (bắt buộc):</div>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={`Ví dụ: fraud domain / chargeback / vi phạm chính sách… (${BLACKLIST_REASON_MIN_LEN}-${BLACKLIST_REASON_MAX_LEN} ký tự)`}
        className="aod-staff__blacklist-input"
        rows={2}
        maxLength={BLACKLIST_REASON_MAX_LEN}
        autoFocus
      />
      <div className="aod-staff__blacklist-actions">
        <button
          type="button"
          onClick={() => { setOpen(false); setReason(''); setError(null); }}
          disabled={pending}
          className="aod-btn-quiet"
        >
          Huỷ
        </button>
        <button
          type="button"
          onClick={submitBlacklist}
          disabled={pending || reason.trim().length < BLACKLIST_REASON_MIN_LEN}
          className="aod-btn-quiet aod-btn-quiet--red aod-btn-quiet--strong"
        >
          {pending ? 'Đang xử lý…' : 'Xác nhận blacklist'}
        </button>
      </div>
      {error && <span className="aod-staff__msg aod-staff__msg--bad">{error}</span>}
    </div>
  );
}
