'use client';

// K4 · FUND v2 (D114 · 17/08) — Người Góp = TÀI KHOẢN THẬT, chỉ FOUNDER+.
//
// Trước K4: input text tự do "Jason" cứng mặc định (dòng 27 cũ) — một lỗi chính
// tả đẻ ra một "người mới" (A. Châu / Châu / a chau → 3 số dư khác nhau).
// Sau K4: <select> nạp từ FOUNDER+ workspace hiện tại (props · server đã kiểm).
// KHÔNG mặc định người nào — bắt chọn (D114b · client đỡ ma sát, server là cổng).

import { useState } from 'react';

export type FounderOption = { id: number; name: string; email: string };

type Props = {
  founders: FounderOption[];
  onCreated: (row: unknown) => void;
  onClose: () => void;
};

function todayVN(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function ContribFormModal({ founders, onCreated, onClose }: Props) {
  const [date, setDate] = useState(todayVN());
  const [amount, setAmount] = useState('5000000');
  // D114b: KHÔNG mặc định — bắt chọn. Client rỗng ⇒ nút Lưu disabled.
  const [contributorUserId, setContributorUserId] = useState<string>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const noFounders = founders.length < 1;
  const insufficient = founders.length < 2; // D114d cảnh báo vận hành (Châu/Giang chưa có tài khoản)

  async function submit() {
    setError(null);
    if (!date) return setError('Ngày bắt buộc');
    const amountN = Number(amount);
    if (!(amountN > 0)) return setError('Số tiền phải > 0');
    const uid = Number(contributorUserId);
    if (!Number.isFinite(uid) || uid <= 0) return setError('Chọn Người góp');

    setBusy(true);
    try {
      const res = await fetch('/api/treasury/fund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, amount: amountN, currency: 'VND', contributorUserId: uid, note: note || null }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      onCreated(j.row);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.5)' }}
      onClick={busy ? undefined : onClose}
    >
      <div
        className="card p-5 w-full mx-4"
        style={{ maxWidth: 480, background: 'var(--surface, #fff)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-lg font-semibold">+ Góp Quỹ</h3>
        </div>

        {noFounders && (
          <div className="text-xs mb-3 p-2 rounded" style={{ background: 'var(--status-bad-bg, #f8d7da)', color: 'var(--status-bad-fg, #842029)' }}>
            <b>CẢNH BÁO:</b> Workspace này CHƯA có tài khoản FOUNDER — tạo tài khoản ở /users, sau đó gán Membership.role=FOUNDER ở /workspaces (D114d).
          </div>
        )}
        {!noFounders && insufficient && (
          <div className="text-xs mb-3 p-2 rounded" style={{ background: 'var(--status-warn-bg, #fff3cd)', color: 'var(--status-warn-fg, #664d03)' }}>
            <b>Chú ý:</b> Chỉ có {founders.length} tài khoản FOUNDER — Châu/Giang chưa có tài khoản thì không ghi được khoản góp của họ (D114d).
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 mb-3">
          <div>
            <label className="text-xs muted block mb-1">Ngày *</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="lp-input w-full" />
          </div>
          <div>
            <label className="text-xs muted block mb-1">Số tiền (VNĐ) *</label>
            <input type="number" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="lp-input w-full" />
          </div>
          <div>
            <label className="text-xs muted block mb-1">Người góp * <span className="muted">(FOUNDER+ workspace này)</span></label>
            <select
              value={contributorUserId}
              onChange={(e) => setContributorUserId(e.target.value)}
              className="lp-input w-full"
              disabled={noFounders}
            >
              <option value="">— Chọn người góp —</option>
              {founders.map((f) => (
                <option key={f.id} value={f.id}>{f.name} ({f.email})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs muted block mb-1">Ghi chú</label>
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="lp-input w-full" />
          </div>
        </div>

        {error && (
          <div className="text-xs mb-3" style={{ color: 'var(--status-bad-fg, #842029)' }}>{error}</div>
        )}

        <div className="flex justify-end gap-2">
          <button className="lp-btn" onClick={onClose} disabled={busy}>Huỷ</button>
          <button className="lp-btn lp-btn-primary" onClick={submit} disabled={busy || noFounders || !contributorUserId}>
            {busy ? '…' : 'Lưu góp quỹ'}
          </button>
        </div>
      </div>
    </div>
  );
}
