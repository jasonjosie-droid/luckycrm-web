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
//
// K-AOD-δ (2026-09-14 · Master 3 · D398 · D430 · §3-REV-M3.4): NEW variant
// `offer-detail-v2` renders 5 fields (spec:635-647): Profile code picker (link-
// grouped hint per §3-REV-M3.4, POST body remains offer-scoped at M2 · Path C)
// · Kỳ · Số tiền · Đơn vị · Status (default PENDING). RECEIVED status auto-sets
// receivedAt=now (D430). Other 4 fields (network · expectedAt · matchedCid ·
// notes) stay at /commission default variant. Default variant path is byte-
// identical (screenshot pre/post compare in SHIP).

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

// K-AOD-δ · D430 · Offer-detail-v2 picker choice — one row per link (grouped
// visually by participation in the dropdown). Selection is a UI hint at M2
// (§3-REV-M3.4 Path C · POST body still carries offerId). refLinkId is kept in
// the item shape so kỳ 4 K-MONEY-GRAIN can start submitting it without
// re-wiring the picker.
export type OfferDetailChoice = {
  offerId: number;
  code: string;                          // display label (e.g. RefLink code EVB-NVMINH-01-L01 or ref chip)
  refCode: string | null;                // ?via= value
  employeeName?: string | null;          // owner-adjacent label — display only
  refLinkId?: number | null;             // reserved for kỳ 4 backfill · unused at M2
  groupLabel?: string | null;            // header row inside dropdown (participation code)
};

export type CommissionEntryFormProps = {
  /**
   * Nếu truyền ⇒ chế độ "pinned": offerName readonly, gửi kèm offerId. Dùng ở
   * tab Commission của offer detail. Không truyền ⇒ chế độ free-text (dùng ở
   * /commission).
   */
  pinnedOffer?: { offerId: number; offerName: string };
  /**
   * K-AOD-δ · D398 · D430 — 'default' = /commission legacy (9 fields · byte-
   * identical rendering). 'offer-detail-v2' = 5-field spec-parity form for
   * /affiliate-offers/[id]?tab=commission (Nhập Liệu Hoa Hồng · spec:628-649).
   */
  variant?: 'default' | 'offer-detail-v2';
  /**
   * offer-detail-v2 only · picker choices (RefLinks of this offer grouped by
   * participation). Ignored in 'default' variant.
   */
  offerChoices?: OfferDetailChoice[];
  /**
   * offer-detail-v2 only · label of the human currently signed in (rendered as
   * "đang nhập: <name>" chip on the form header · spec:633). Ignored in 'default'.
   */
  enteredByName?: string | null;
};

type EntryResult = { ok: boolean; error?: string; entryId?: number };

export default function CommissionEntryForm({
  pinnedOffer,
  variant = 'default',
  offerChoices,
  enteredByName,
}: CommissionEntryFormProps) {
  const router = useRouter();

  // 11 useState của form — trước tách sống ở CommissionClient.tsx:99-109.
  const [entryReceivedAt, setEntryReceivedAt] = useState<string>(() => new Date().toISOString().slice(0, 10));
  // K4a-REMIND (2026-08-30) · NGÀY DỰ KIẾN nhận — tuỳ chọn. Rỗng ⇒ không gửi (server để NULL).
  // Nuôi rule ruleCommissionOverdue3d (alert khi PENDING quá hạn 3 ngày · GATE §14 G5).
  const [entryExpectedAt, setEntryExpectedAt] = useState<string>('');
  const [entryEarnedMonth, setEntryEarnedMonth] = useState<string>(() => defaultEarnedMonthNow());
  // K-AOD-δ · D430 § default status: 'offer-detail-v2' opens on PENDING (spec:646
  // shows PENDING selected · an operator recording a new period as pending payout);
  // 'default' variant keeps historical RECEIVED default (CommissionClient.tsx behaviour).
  const [entryStatus, setEntryStatus] = useState<'RECEIVED' | 'PENDING' | 'APPROVED' | 'DECLINED'>(
    variant === 'offer-detail-v2' ? 'PENDING' : 'RECEIVED',
  );
  const [entryOfferName, setEntryOfferName] = useState(pinnedOffer?.offerName ?? '');
  const [entryNetwork, setEntryNetwork] = useState('');
  const [entryAmount, setEntryAmount] = useState<string>('');
  const [entryCurrency, setEntryCurrency] = useState<string>('USD');
  const [entryMatchedCid, setEntryMatchedCid] = useState<string>('');
  const [entryNotes, setEntryNotes] = useState<string>('');
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryResult, setEntryResult] = useState<EntryResult | null>(null);

  // K-AOD-δ · picker state (offer-detail-v2 only). Default choice = first item
  // (participation-scoped list is small · pre-selected keeps flow instant).
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<OfferDetailChoice | null>(() =>
    variant === 'offer-detail-v2' && offerChoices && offerChoices.length > 0 ? offerChoices[0] : null,
  );

  async function submitManualEntry() {
    if (variant === 'offer-detail-v2') {
      // §3-REV-M3.4 · picker acts as UI hint; POST body still submits offerId
      // (writer offer-scoped at M2 · Path C · kỳ 4 K-MONEY-GRAIN repoints).
      const targetOfferId = selectedChoice?.offerId ?? pinnedOffer?.offerId;
      if (targetOfferId == null) { setEntryResult({ ok: false, error: 'missing-offer' }); return; }
      const gross = Number(entryAmount);
      if (!Number.isFinite(gross) || gross === 0) { setEntryResult({ ok: false, error: 'invalid-amount' }); return; }
      setEntryBusy(true);
      setEntryResult(null);
      try {
        // D430 · RECEIVED status auto-sets receivedAt=now on the client so the
        // spec-shape 5-field form doesn't need a date input.
        const receivedAtForPost = entryStatus === 'RECEIVED'
          ? new Date().toISOString().slice(0, 10)
          : entryReceivedAt;
        const res = await fetch('/api/commission/manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            offerId: targetOfferId,
            grossAmount: gross,
            currency: entryCurrency.trim().toUpperCase() || 'USD',
            earnedMonth: entryEarnedMonth,
            receivedAt: receivedAtForPost,
            status: entryStatus,
          }),
        });
        const data = (await res.json()) as EntryResult;
        setEntryResult(data);
        if (data.ok) {
          setEntryAmount('');
          setTimeout(() => router.refresh(), 500);
        }
      } catch (err) {
        setEntryResult({ ok: false, error: String((err as Error).message) });
      } finally {
        setEntryBusy(false);
      }
      return;
    }

    // ── DEFAULT variant · path byte-identical to pre-δ (M2 baseline) ──────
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

  // ═══════════════════════════════════════════════════════════════════════
  //  DEFAULT variant · /commission legacy — byte-identical to pre-δ render.
  //  Master 3 SHIP §Prod-verify compares screenshot pre/post to ensure zero
  //  visible drift on the un-pinned surface.
  // ═══════════════════════════════════════════════════════════════════════
  if (variant === 'default') {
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
        <label className="text-xs" title="Ngày dự kiến nhận (tuỳ chọn). Sau 3 ngày quá hạn mà vẫn PENDING sẽ có thông báo nhắc.">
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

  // ═══════════════════════════════════════════════════════════════════════
  //  offer-detail-v2 · 5-field spec-parity form (spec:635-647)
  //  Card wrapper + header owned by CommissionTab; this renders the form row.
  // ═══════════════════════════════════════════════════════════════════════
  const filteredChoices = pickerQuery.trim() === ''
    ? (offerChoices ?? [])
    : (offerChoices ?? []).filter((c) => {
        const q = pickerQuery.toLowerCase();
        return (
          c.code.toLowerCase().includes(q)
          || (c.refCode ?? '').toLowerCase().includes(q)
          || (c.groupLabel ?? '').toLowerCase().includes(q)
          || (c.employeeName ?? '').toLowerCase().includes(q)
        );
      });
  // Group filtered choices by groupLabel (participation code) — keeps insertion
  // order so callers control the layout by pre-sorting offerChoices.
  const groupedChoices: Array<{ groupLabel: string | null; items: OfferDetailChoice[] }> = [];
  for (const c of filteredChoices) {
    const key = c.groupLabel ?? null;
    const last = groupedChoices[groupedChoices.length - 1];
    if (last && last.groupLabel === key) last.items.push(c);
    else groupedChoices.push({ groupLabel: key, items: [c] });
  }
  // Support suppressing enteredByName chip via null (kept for future).
  const showEnteredBy = enteredByName != null && enteredByName.length > 0;
  void showEnteredBy; // reserved for callers wiring the chip in header

  return (
    <div className="aod-comm-form" data-variant="offer-detail-v2">
      <div className="aod-comm-form__field aod-comm-form__field--picker">
        <label className="aod-comm-form__label">Profile code</label>
        <button
          type="button"
          className="aod-picker"
          onClick={() => setPickerOpen((v) => !v)}
          aria-expanded={pickerOpen}
          data-expanded={pickerOpen}
        >
          <span className="aod-picker__value">
            <span className="aod-picker__icon" aria-hidden="true">fingerprint</span>
            {selectedChoice ? (selectedChoice.code) : '— chưa chọn —'}
          </span>
          <span className="aod-picker__caret" aria-hidden="true">unfold_more</span>
        </button>
        {pickerOpen && (
          <div className="aod-picker__panel" role="listbox">
            <div className="aod-picker__search">
              <input
                type="text"
                className="aod-picker__search-input"
                placeholder="Tìm profile code…"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                autoFocus
              />
            </div>
            <div className="aod-picker__list">
              {groupedChoices.length === 0 ? (
                <div className="aod-picker__empty">Không có ref nào để chọn.</div>
              ) : (
                groupedChoices.map((g) => (
                  <div key={g.groupLabel ?? '__none'} className="aod-picker__group">
                    {g.groupLabel != null && (
                      <div className="aod-picker__group-head">{g.groupLabel}</div>
                    )}
                    {g.items.map((it) => {
                      const isSelected = selectedChoice != null
                        && selectedChoice.code === it.code
                        && selectedChoice.offerId === it.offerId;
                      return (
                        <button
                          key={`${it.offerId}-${it.code}`}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          data-selected={isSelected}
                          className={'aod-picker__row' + (isSelected ? ' aod-picker__row--sel' : '')}
                          onClick={() => {
                            setSelectedChoice(it);
                            setPickerOpen(false);
                            setPickerQuery('');
                          }}
                        >
                          <span
                            className="aod-picker__row-check"
                            aria-hidden="true"
                            data-selected={isSelected}
                          >check</span>
                          <span className="aod-picker__row-code">{it.code}</span>
                          <span className="aod-picker__row-meta">
                            {it.refCode ? `?via=${it.refCode}` : '—'}
                            {it.employeeName ? ` · ${it.employeeName}` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <label className="aod-comm-form__field aod-comm-form__field--period">
        <span className="aod-comm-form__label">Kỳ</span>
        <input
          type="month"
          className="aod-comm-form__input"
          value={entryEarnedMonth}
          onChange={(e) => setEntryEarnedMonth(e.target.value)}
        />
      </label>

      <label className="aod-comm-form__field aod-comm-form__field--amount">
        <span className="aod-comm-form__label">Số tiền</span>
        <input
          type="text"
          inputMode="decimal"
          className="aod-comm-form__input aod-comm-form__input--num"
          value={entryAmount}
          onChange={(e) => setEntryAmount(e.target.value)}
          placeholder="0.00"
        />
      </label>

      <label className="aod-comm-form__field aod-comm-form__field--currency">
        <span className="aod-comm-form__label">Đơn vị</span>
        <select
          className="aod-comm-form__input aod-comm-form__input--select"
          value={entryCurrency}
          onChange={(e) => setEntryCurrency(e.target.value)}
        >
          <option value="USD">USD</option>
          <option value="VND">VND</option>
          <option value="EUR">EUR</option>
          <option value="GBP">GBP</option>
        </select>
      </label>

      <label className="aod-comm-form__field aod-comm-form__field--status">
        <span className="aod-comm-form__label">Status</span>
        <select
          className="aod-comm-form__input aod-comm-form__input--select"
          value={entryStatus}
          onChange={(e) => setEntryStatus(e.target.value as typeof entryStatus)}
        >
          <option value="PENDING">PENDING</option>
          <option value="RECEIVED">RECEIVED</option>
          <option value="APPROVED">APPROVED</option>
          <option value="DECLINED">DECLINED</option>
        </select>
      </label>

      <button
        type="button"
        className="aod-btn-primary aod-comm-form__submit"
        onClick={submitManualEntry}
        disabled={entryBusy || !entryAmount}
      >
        <span className="aod-btn-primary__icon" aria-hidden="true">add</span>
        {entryBusy ? 'Đang lưu…' : 'Thêm'}
      </button>

      {entryResult && (
        <div className="aod-comm-form__msg" role="status">
          {entryResult.ok
            ? <span className="aod-comm-form__msg--ok">Đã lưu (id={entryResult.entryId})</span>
            : <span className="aod-comm-form__msg--err">Lỗi: {entryResult.error}</span>}
        </div>
      )}
    </div>
  );
}
