// IA/N1b-2 V0 · Form nhập tay 1 dòng commission — tách khỏi CommissionClient.tsx
// (§4.5g chốt 3 — cổng cả khối N1b-2). Trước tách: JSX inline 89 dòng dùng 11
// useState của parent 554 dòng ⇒ không thể tái dùng ở tab Commission của offer
// detail nếu không tách. Có 2 nơi import ⇒ luật mẹ [[second-copy-always-drifts]]:
// bản thứ hai không sai lúc sinh ra, sai ở lần sửa đầu tiên của bản gốc.
//
// 2 chế độ (§4.5g chốt 2):
//   · free-text  : /commission — offerName editable, gửi theo name (tương thích ngược)
//   · pinned     : tab Commission offer detail — offerName readonly + gửi kèm offerId
//                  (API /api/commission/manual N1a V1b-a nhận offerId, ưu tiên id hơn name)
//
// 9 field port đầy đủ (§4.5f rà DEMO_NOTES sai 8, thiếu Matched CID):
//   Offer name * · Network · Gross amount * · Currency · Kỳ (earnedMonth) * ·
//   Ngày nhận (receivedAt) · Trạng thái * · Matched CID · Notes
//
// Hành vi ẩn (CommissionClient.tsx:316-328): đổi receivedAt ⇒ tự set earnedMonth
// = tháng trước (net-30 default). User sửa tay thì giá trị tay dính lại.

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

// L-4 v9 (2026-08-05) · Default earnedMonth cho form. Mặc định = tháng trước
// hôm nay VN — khớp giả thiết net-30. User có thể đổi tay qua month picker.
export function defaultEarnedMonthNow(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1; // 1..12
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return `${py}-${String(pm).padStart(2, '0')}`;
}

function priorMonthOfDate(dateStr: string): string | null {
  const m = /^(\d{4})-(\d{2})/.exec(dateStr);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const py = mo === 1 ? y - 1 : y;
  const pm = mo === 1 ? 12 : mo - 1;
  return `${py}-${String(pm).padStart(2, '0')}`;
}

export type CommissionEntryFormProps = {
  /**
   * Nếu truyền ⇒ chế độ "pinned": offerName readonly, gửi kèm offerId. Dùng ở
   * tab Commission của offer detail. Không truyền ⇒ chế độ free-text (dùng ở
   * /commission).
   */
  pinnedOffer?: { offerId: number; offerName: string };
};

type EntryResult = { ok: boolean; error?: string; entryId?: number };

export default function CommissionEntryForm({ pinnedOffer }: CommissionEntryFormProps) {
  const router = useRouter();

  // 11 useState của form — trước tách sống ở CommissionClient.tsx:99-109.
  const [entryReceivedAt, setEntryReceivedAt] = useState<string>(() => new Date().toISOString().slice(0, 10));
  // K4a-REMIND (2026-08-30) · NGÀY DỰ KIẾN nhận — tuỳ chọn. Rỗng ⇒ không gửi (server để NULL).
  // Nuôi rule ruleCommissionOverdue3d (alert khi PENDING quá hạn 3 ngày · GATE §14 G5).
  const [entryExpectedAt, setEntryExpectedAt] = useState<string>('');
  const [entryEarnedMonth, setEntryEarnedMonth] = useState<string>(() => defaultEarnedMonthNow());
  const [entryStatus, setEntryStatus] = useState<'RECEIVED' | 'PENDING' | 'APPROVED' | 'DECLINED'>('RECEIVED');
  const [entryOfferName, setEntryOfferName] = useState(pinnedOffer?.offerName ?? '');
  const [entryNetwork, setEntryNetwork] = useState('');
  const [entryAmount, setEntryAmount] = useState<string>('');
  const [entryCurrency, setEntryCurrency] = useState<string>('USD');
  const [entryMatchedCid, setEntryMatchedCid] = useState<string>('');
  const [entryNotes, setEntryNotes] = useState<string>('');
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryResult, setEntryResult] = useState<EntryResult | null>(null);

  async function submitManualEntry() {
    if (!entryOfferName.trim()) { setEntryResult({ ok: false, error: 'missing-offer-name' }); return; }
    const gross = Number(entryAmount);
    if (!Number.isFinite(gross) || gross === 0) { setEntryResult({ ok: false, error: 'invalid-amount' }); return; }
    setEntryBusy(true);
    setEntryResult(null);
    try {
      const res = await fetch('/api/commission/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          offerName: entryOfferName.trim(),
          // pinned mode gửi kèm offerId — server ƯU TIÊN id hơn name (§4.5g chốt 2).
          ...(pinnedOffer ? { offerId: pinnedOffer.offerId } : {}),
          network: entryNetwork.trim() || null,
          grossAmount: gross,
          currency: entryCurrency.trim().toUpperCase() || 'USD',
          matchedCid: entryMatchedCid.trim() || null,
          notes: entryNotes.trim() || null,
          earnedMonth: entryEarnedMonth,
          receivedAt: entryReceivedAt,
          // K4a-REMIND · gửi expectedAt khi user điền · rỗng ⇒ omit ⇒ server để NULL.
          ...(entryExpectedAt ? { expectedAt: entryExpectedAt } : {}),
          status: entryStatus,
        }),
      });
      const data = (await res.json()) as EntryResult;
      setEntryResult(data);
      if (data.ok) {
        // Free-text mode: xoá field. Pinned mode: giữ offerName (khoá), xoá còn lại.
        if (!pinnedOffer) setEntryOfferName('');
        setEntryAmount('');
        setEntryMatchedCid('');
        setEntryNotes('');
        setEntryExpectedAt('');
        setTimeout(() => router.refresh(), 500);
      }
    } catch (err) {
      setEntryResult({ ok: false, error: String((err as Error).message) });
    } finally {
      setEntryBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
      <label className="text-xs">
        Offer name *
        <input
          className="lp-input w-full mt-1"
          value={entryOfferName}
          onChange={(e) => setEntryOfferName(e.target.value)}
          placeholder="VD: Booking.com Nov 2026"
          readOnly={!!pinnedOffer}
          title={pinnedOffer ? 'Offer đã cố định theo dự án hiện tại' : undefined}
        />
      </label>
      <label className="text-xs">
        Network
        <input
          className="lp-input w-full mt-1"
          value={entryNetwork}
          onChange={(e) => setEntryNetwork(e.target.value)}
          placeholder="VD: Awin / CJ"
        />
      </label>
      <label className="text-xs">
        Gross amount *
        <input
          className="lp-input w-full mt-1 font-mono"
          value={entryAmount}
          onChange={(e) => setEntryAmount(e.target.value)}
          inputMode="decimal"
          placeholder="1500.00"
        />
      </label>
      <label className="text-xs">
        Currency
        <input
          className="lp-input w-full mt-1 font-mono"
          value={entryCurrency}
          onChange={(e) => setEntryCurrency(e.target.value)}
          maxLength={3}
        />
      </label>
      <label className="text-xs" title="Kỳ phát sinh — trục kế toán N2. Mặc định = tháng trước ngày nhận. Đổi tay cho đối tác net-7.">
        Kỳ (earnedMonth) *
        <input
          className="lp-input w-full mt-1 font-mono"
          type="month"
          value={entryEarnedMonth}
          onChange={(e) => setEntryEarnedMonth(e.target.value)}
        />
      </label>
      <label className="text-xs" title="Ngày thực nhận tiền (payout date từ đối tác).">
        Ngày nhận (receivedAt)
        <input
          className="lp-input w-full mt-1 font-mono"
          type="date"
          value={entryReceivedAt}
          onChange={(e) => {
            setEntryReceivedAt(e.target.value);
            // Auto-update earnedMonth to priorMonth of new receivedAt (net-30 default).
            // User override sticks — this only fires when receivedAt changes.
            const pm = priorMonthOfDate(e.target.value);
            if (pm) setEntryEarnedMonth(pm);
          }}
        />
      </label>
      <label className="text-xs" title="K4a-REMIND · NGÀY DỰ KIẾN nhận (tuỳ chọn). Sau 3 ngày quá hạn mà PENDING sẽ bắn alert nhắc.">
        Ngày dự kiến nhận (tuỳ chọn)
        <input
          className="lp-input w-full mt-1 font-mono"
          type="date"
          value={entryExpectedAt}
          onChange={(e) => setEntryExpectedAt(e.target.value)}
          placeholder="Ngày dự kiến nhận (tuỳ chọn)"
        />
      </label>
      <label className="text-xs" title="RECEIVED = chia tiền dùng cột này. PENDING/APPROVED = dự kiến. DECLINED = loại.">
        Trạng thái *
        <select
          className="lp-input w-full mt-1 font-mono"
          value={entryStatus}
          onChange={(e) => setEntryStatus(e.target.value as typeof entryStatus)}
        >
          <option value="RECEIVED">RECEIVED (đã nhận)</option>
          <option value="PENDING">PENDING (chờ duyệt)</option>
          <option value="APPROVED">APPROVED (đã duyệt, chờ trả)</option>
          <option value="DECLINED">DECLINED (bị từ chối)</option>
        </select>
      </label>
      <label className="text-xs">
        Matched CID
        <input
          className="lp-input w-full mt-1 font-mono"
          value={entryMatchedCid}
          onChange={(e) => setEntryMatchedCid(e.target.value)}
          placeholder="123-456-7890"
        />
      </label>
      <label className="text-xs col-span-full md:col-span-4">
        Notes
        <input
          className="lp-input w-full mt-1"
          value={entryNotes}
          onChange={(e) => setEntryNotes(e.target.value)}
          placeholder="ghi chú tự do"
        />
      </label>
      <div className="flex items-center gap-3 mt-3 col-span-full">
        <button
          className="lp-btn lp-btn-primary"
          onClick={submitManualEntry}
          disabled={entryBusy || !entryOfferName || !entryAmount}
        >
          {entryBusy ? 'Đang lưu…' : 'Thêm dòng'}
        </button>
        {entryResult && (
          entryResult.ok
            ? <span className="text-sm text-data-pos">Đã lưu (id={entryResult.entryId})</span>
            : <span className="text-sm" style={{ color: 'var(--data-neg)' }}>Lỗi: {entryResult.error}</span>
        )}
      </div>
    </div>
  );
}
