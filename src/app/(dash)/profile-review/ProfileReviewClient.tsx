'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Candidate = {
  linkId: number;
  gpmProfileId: number;
  profileName: string;
  gpmVersion: string;
  confidence: string;
  lastSeenAt: string;
  timesSeen: number;
};

type Item = {
  cid: string;
  accountName: string | null;
  currency: string | null;
  candidates: Candidate[];
};

type Profile = { id: number; profileName: string; gpmVersion: string };

export default function ProfileReviewClient({ items, allProfiles }: { items: Item[]; allProfiles: Profile[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<string>('');

  async function onConfirm(gpmProfileId: number, linkId: number) {
    if (busy) return;
    setBusy(linkId);
    setMsg('');
    try {
      const res = await fetch(`/api/gpm-profiles/${gpmProfileId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ linkId }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'unknown');
      setMsg(`✓ Confirmed CID ${data.cid} → profile ${gpmProfileId}`);
      router.refresh();
    } catch (err) {
      setMsg('Lỗi: ' + String((err as Error).message));
    } finally {
      setBusy(null);
    }
  }

  async function onOverride(linkId: number, newGpmProfileId: number) {
    if (busy || !newGpmProfileId) return;
    if (!confirm('Chuyển CID này sang profile khác?')) return;
    setBusy(linkId);
    setMsg('');
    try {
      const res = await fetch(`/api/gpm-profiles/link/${linkId}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newGpmProfileId }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'unknown');
      setMsg(`✓ Override CID ${data.cid} → profile ${newGpmProfileId}`);
      router.refresh();
    } catch (err) {
      setMsg('Lỗi: ' + String((err as Error).message));
    } finally {
      setBusy(null);
    }
  }

  if (items.length === 0) {
    return (
      <div className="card p-8 text-center muted">
        Không có CID nào cần xác nhận. Tất cả link CID ↔ Profile đang HIGH confidence.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {msg && <div className="card p-3 text-sm">{msg}</div>}
      {items.map((item) => (
        <div key={item.cid} className="card p-4">
          <div className="flex items-baseline gap-3 mb-3">
            <div className="font-mono font-bold">{item.cid}</div>
            <div className="font-medium">{item.accountName || '(no name)'}</div>
            <div className="muted text-xs">{item.currency || '—'}</div>
          </div>
          <div className="space-y-2">
            {item.candidates.map((c) => (
              <div key={c.linkId} className="flex items-center gap-3 p-2 rounded" style={{ background: 'var(--bg-alt, var(--surface-raised))' }}>
                <div className="flex-1">
                  <div className="font-medium">{c.profileName}</div>
                  <div className="muted text-xs">
                    GPM {c.gpmVersion} · seen {c.timesSeen}× · last {new Date(c.lastSeenAt).toLocaleString('vi-VN')}
                  </div>
                </div>
                <button
                  className="lp-btn lp-btn-primary"
                  disabled={busy === c.linkId}
                  onClick={() => onConfirm(c.gpmProfileId, c.linkId)}
                >
                  {busy === c.linkId ? '…' : 'Confirm profile này'}
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border, #eee)' }}>
            <label className="text-xs muted">Hoặc chuyển CID này sang profile khác:</label>
            <div className="flex items-center gap-2 mt-1">
              <select
                id={`override-${item.cid}`}
                className="lp-input"
                style={{ flex: 1 }}
                defaultValue=""
              >
                <option value="">— Chọn profile —</option>
                {allProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.profileName} (GPM {p.gpmVersion})
                  </option>
                ))}
              </select>
              <button
                className="lp-btn"
                disabled={busy !== null}
                onClick={() => {
                  const sel = document.getElementById(`override-${item.cid}`) as HTMLSelectElement;
                  const id = Number(sel.value);
                  if (id && item.candidates[0]) onOverride(item.candidates[0].linkId, id);
                }}
              >
                Override
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
