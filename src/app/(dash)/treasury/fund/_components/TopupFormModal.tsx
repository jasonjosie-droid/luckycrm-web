'use client';

// K3a-v2-FIX-2 · V-F2-1 — Form nhập đợt nạp 5 vế (M14+M15+M3+D89+D90).
// Nhập: ngày · loại TK (Taxonomy) · đơn vị (Currency) · lượng ĐÍCH (Quỹ Ads) ·
//       lượng NGUỒN (Tiền Chuyển) · rate ₫/đơn vị · (tuỳ chọn) dự án · CID · ghi chú.
// [HARD] KHÔNG có ô nhập `feeAmount` / `TT VNĐ` — hiện tính SỐNG dưới form:
//       phí   = amountSource − amount           (in native currency)
//       TT VNĐ = rateVndPerUnit × amountSource  (SHEET §1 G=F×D · fix bug A)
//   Lưu vẫn KHÔNG lưu 2 số này (schema drop cột từ K3a-v2).
// Dropdown loại TK + đơn vị lấy TỪ BẢNG (không hằng — D89 · D90 · guard b1).
// POST /api/treasury/topup (đã có sẵn) — 5 vế đủ + affiliateOfferId + cid + note.
// Quyền: cùng bậc form góp quỹ (LEADER+ · D92a) — API tự gác qua requireTreasuryWrite.
// Khuôn giao diện: theo K3B `commission/CommissionClient.tsx:677-788` — fixed inset-0 modal.

import { useMemo, useState } from 'react';

type CurrencyOpt = { id: number; code: string; name: string; decimals: number };
type OfferOpt = { id: number; offerName: string };

type Props = {
  accountTypes: string[];
  currencies: CurrencyOpt[];
  affiliateOffers: OfferOpt[];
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

export default function TopupFormModal({ accountTypes, currencies, affiliateOffers, onCreated, onClose }: Props) {
  const [date, setDate] = useState(todayVN());
  const [accountType, setAccountType] = useState(accountTypes[0] ?? '');
  const [currencyCode, setCurrencyCode] = useState(currencies.find((c) => c.code !== 'VND')?.code ?? currencies[0]?.code ?? '');
  const [amount, setAmount] = useState('');           // lượng ĐÍCH (Quỹ Ads)
  const [amountSource, setAmountSource] = useState(''); // lượng NGUỒN (Tiền Chuyển)
  const [rateVndPerUnit, setRateVndPerUnit] = useState('');
  const [affiliateOfferId, setAffiliateOfferId] = useState<string>(affiliateOffers[0] ? String(affiliateOffers[0].id) : '');
  const [cid, setCid] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currencyId = useMemo(() => currencies.find((c) => c.code === currencyCode)?.id ?? null, [currencies, currencyCode]);

  // Suy ra sống: phí + TT VNĐ. Không có ô nhập, không lưu.
  const amountN = Number(amount);
  const amountSourceN = Number(amountSource);
  const rateN = Number(rateVndPerUnit);
  const feeDerived =
    Number.isFinite(amountN) && Number.isFinite(amountSourceN) && amountSourceN >= amountN
      ? amountSourceN - amountN
      : null;
  const ttVndDerived =
    Number.isFinite(rateN) && rateN > 0 && Number.isFinite(amountSourceN) && amountSourceN > 0
      ? rateN * amountSourceN
      : null;

  async function submit() {
    setError(null);
    if (!date) return setError('Ngày bắt buộc');
    if (!accountType) return setError('Loại TK bắt buộc');
    if (!currencyCode || currencyId == null) return setError('Đơn vị bắt buộc');
    if (!(amountN > 0)) return setError('Quỹ Ads (đích) phải > 0');
    if (!affiliateOfferId) return setError('Dự án bắt buộc');
    if (amountSource !== '' && !(amountSourceN >= amountN)) return setError('Tiền Chuyển phải ≥ Quỹ Ads (phí không âm)');
    if (rateVndPerUnit !== '' && !(rateN > 0)) return setError('Rate phải > 0');

    setBusy(true);
    try {
      const res = await fetch('/api/treasury/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          affiliateOfferId: Number(affiliateOfferId),
          cid: cid || null,
          accountType,
          amount: amountN,
          amountSource: amountSource === '' ? null : amountSourceN,
          currency: currencyCode,
          currencyId,
          rateVndPerUnit: rateVndPerUnit === '' ? null : rateN,
          note: note || null,
        }),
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
        style={{ maxWidth: 680, background: 'var(--surface, #fff)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-lg font-semibold">+ Đợt nạp mới · <span className="muted text-sm font-normal">5 vế (D86 · SHEET §1)</span></h3>
        </div>
        <div className="text-xs muted mb-4">
          Phí và TT VNĐ <b>không có ô nhập</b> — hiện tính sống. Rate là <b>giá mua</b> (D30a).
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-xs muted block mb-1">Ngày *</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="lp-input w-full" />
          </div>
          <div>
            <label className="text-xs muted block mb-1">Loại TK * <span className="muted">(Taxonomy)</span></label>
            <select value={accountType} onChange={(e) => setAccountType(e.target.value)} className="lp-input w-full">
              {accountTypes.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs muted block mb-1">Đơn vị * <span className="muted">(Currency)</span></label>
            <select value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)} className="lp-input w-full">
              {currencies.filter((c) => c.code !== 'VND').map((c) => (
                <option key={c.id} value={c.code}>{c.code} — {c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs muted block mb-1">Dự án *</label>
            <select value={affiliateOfferId} onChange={(e) => setAffiliateOfferId(e.target.value)} className="lp-input w-full">
              {affiliateOffers.map((o) => <option key={o.id} value={String(o.id)}>{o.offerName}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs muted block mb-1">Quỹ Ads (ĐÍCH) * <span className="muted">{currencyCode}</span></label>
            <input type="number" step="0.000001" value={amount} onChange={(e) => setAmount(e.target.value)} className="lp-input w-full" placeholder="Số đơn vị vào Ads account" />
          </div>
          <div>
            <label className="text-xs muted block mb-1">Tiền Chuyển (NGUỒN) <span className="muted">{currencyCode}</span></label>
            <input type="number" step="0.000001" value={amountSource} onChange={(e) => setAmountSource(e.target.value)} className="lp-input w-full" placeholder="Số đơn vị sent (bao gồm phí)" />
          </div>
          <div className="col-span-2">
            <label className="text-xs muted block mb-1">Rate (₫/{currencyCode || 'đơn vị'}) · <span className="muted">GIÁ MUA</span></label>
            <input type="number" step="0.000001" value={rateVndPerUnit} onChange={(e) => setRateVndPerUnit(e.target.value)} className="lp-input w-full" placeholder="Nhập tay từng đợt (SHEET §1 F)" />
          </div>
          <div>
            <label className="text-xs muted block mb-1">CID <span className="muted">(tuỳ chọn)</span></label>
            <input type="text" value={cid} onChange={(e) => setCid(e.target.value)} className="lp-input w-full" placeholder="Google Ads CID" />
          </div>
          <div>
            <label className="text-xs muted block mb-1">Ghi chú</label>
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="lp-input w-full" />
          </div>
        </div>

        {/* Suy ra sống — Phí + TT VNĐ. KHÔNG có ô nhập, hiện readonly. */}
        <div className="p-3 mb-3 rounded text-sm" style={{ background: 'var(--surface-raised, #f5f5f5)', border: '1px solid var(--border, #ddd)' }}>
          <div className="mb-1"><b>Phí (suy ra):</b> <span className="font-mono">{feeDerived == null ? '—' : `${feeDerived.toLocaleString()} ${currencyCode}`}</span></div>
          <div><b>TT VNĐ (suy ra · giá mua):</b> <span className="font-mono">{ttVndDerived == null ? '—' : `₫${Math.round(ttVndDerived).toLocaleString()}`}</span></div>
        </div>

        {error && (
          <div className="text-xs mb-3" style={{ color: 'var(--status-bad-fg, #842029)' }}>{error}</div>
        )}

        <div className="flex justify-end gap-2">
          <button className="lp-btn" onClick={onClose} disabled={busy}>Huỷ</button>
          <button className="lp-btn lp-btn-primary" onClick={submit} disabled={busy}>
            {busy ? '…' : 'Lưu đợt nạp'}
          </button>
        </div>
      </div>
    </div>
  );
}
