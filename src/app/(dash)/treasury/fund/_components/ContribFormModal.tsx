'use client';

// K3a-v2-FIX-2 · V-F2-5 · D92b — Form góp quỹ modal, thay 4 hộp `prompt()` liên tiếp.
// Trước: `FundWorkspace.addContribution()` hỏi 4 hộp prompt(): ngày · số tiền · người · ghi chú.
// Jason: "rất bất tiện và trải nghiệm người dùng rất kém".
// Sau: cùng khuôn biểu mẫu với TopupFormModal (V-F2-1) — mọi ô nhìn thấy cùng lúc, sửa được
// trước khi gửi, kiểm tra tại chỗ. Hai luồng nhập trong CÙNG một trang phải cùng ngôn ngữ thị giác.

import { useState } from 'react';

type Props = {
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

export default function ContribFormModal({ onCreated, onClose }: Props) {
  const [date, setDate] = useState(todayVN());
  const [amount, setAmount] = useState('5000000');
  const [contributor, setContributor] = useState('Jason');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!date) return setError('Ngày bắt buộc');
    const amountN = Number(amount);
    if (!(amountN > 0)) return setError('Số tiền phải > 0');
    if (!contributor.trim()) return setError('Người góp bắt buộc');

    setBusy(true);
    try {
      const res = await fetch('/api/treasury/fund', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, amount: amountN, currency: 'VND', contributor: contributor.trim(), note: note || null }),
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
            <label className="text-xs muted block mb-1">Người góp *</label>
            <input type="text" value={contributor} onChange={(e) => setContributor(e.target.value)} className="lp-input w-full" />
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
          <button className="lp-btn lp-btn-primary" onClick={submit} disabled={busy}>
            {busy ? '…' : 'Lưu góp quỹ'}
          </button>
        </div>
      </div>
    </div>
  );
}
