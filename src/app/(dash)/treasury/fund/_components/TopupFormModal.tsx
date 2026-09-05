'use client';

// K3a-v2-FIX-2 · V-F2-1 — Form nhập đợt nạp 5 vế (M14+M15+M3+D89+D90).
// Nhập: ngày · loại TK (Taxonomy) · đơn vị (Currency) · lượng ĐÍCH (Quỹ Ads) ·
//       lượng NGUỒN (Tiền Chuyển) · rate ₫/đơn vị · Nạp vào (nơi giữ tiền) ·
//       (tuỳ chọn) dự án · CID · ghi chú.
// [HARD] KHÔNG có ô nhập `feeAmount` / `TT VNĐ` — hiện tính SỐNG dưới form:
//       phí   = amountSource − amount           (in native currency)
//       TT VNĐ = rateVndPerUnit × amountSource  (SHEET §1 G=F×D · fix bug A)
//   Lưu vẫn KHÔNG lưu 2 số này (schema drop cột từ K3a-v2).
// Dropdown loại TK + đơn vị lấy TỪ BẢNG (không hằng — D89 · D90 · guard b1).
// POST /api/treasury/topup (create) · PATCH /api/treasury/topup/[id] (edit) —
// 5 vế đủ + destinationAccountId + affiliateOfferId(tuỳ chọn) + cid + note.
// Quyền: cùng bậc form góp quỹ (LEADER+ · D92a) — API tự gác qua requireTreasuryWrite.
// Khuôn giao diện: theo K3B `commission/CommissionClient.tsx:677-788` — fixed inset-0 modal.
//
// K-TOPUP-CRUD-α+ δ (2026-09-05 · D354 · D356):
//   · vế i: mode='create' | 'edit' + initialRow preload cho PATCH — cùng shell,
//     đổi URL/method theo mode.
//   · vế ii: dropdown "Nạp vào" (TreasuryAccount) REQUIRED · option cuối "+ Tạo
//     mới nơi giữ tiền" chỉ render khi canCreateTreasuryAccount=true (D356 · Jason
//     phán 05/09 Q86=(a) FOUNDER-only · mô hình D198 hide-everything ở option scope).
//   · vế iii: "Dự án" ĐÃ optional — label đổi, first option "— Không gán —".

import { useMemo, useState } from 'react';

type CurrencyOpt = { id: number; code: string; name: string; decimals: number };
type OfferOpt = { id: number; offerName: string };
type TreasuryAccountOpt = { id: number; kind: string; name: string; active: boolean };

// TopupRow — shape khớp Topup ở FundWorkspace (post-α+ schema · nullable
// affiliateOfferId + destinationAccountId). Preload cho mode='edit'.
type TopupRow = {
  id: number;
  date: string;
  affiliateOfferId: number | null;
  destinationAccountId: number | null;
  cid: string | null;
  accountType: string;
  amount: string;
  amountSource: string | null;
  currency: string;
  currencyId: number | null;
  rateVndPerUnit: string | null;
  status: string;
  paidBy: string | null;
  note: string | null;
};

type Props = {
  accountTypes: string[];
  currencies: CurrencyOpt[];
  affiliateOffers: OfferOpt[];
  treasuryAccounts: TreasuryAccountOpt[];
  canCreateTreasuryAccount: boolean;
  mode?: 'create' | 'edit';
  initialRow?: TopupRow | null;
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

const KIND_SUGGESTIONS = ['EWALLET', 'VCC_PROVIDER', 'WALLET_USDT', 'AGENCY', 'GADS', 'OTHER'];

export default function TopupFormModal({
  accountTypes,
  currencies,
  affiliateOffers,
  treasuryAccounts,
  canCreateTreasuryAccount,
  mode = 'create',
  initialRow = null,
  onCreated,
  onClose,
}: Props) {
  const isEdit = mode === 'edit' && initialRow != null;
  // K-TOPUP-CRUD-α+ δ: state initializers preload từ initialRow khi edit;
  // giữ nguyên hành vi create khi không có initialRow.
  const [date, setDate] = useState(isEdit ? String(initialRow.date).slice(0, 10) : todayVN());
  const [accountType, setAccountType] = useState(
    isEdit ? initialRow.accountType : accountTypes[0] ?? '',
  );
  const [currencyCode, setCurrencyCode] = useState(
    isEdit ? initialRow.currency : currencies.find((c) => c.code !== 'VND')?.code ?? currencies[0]?.code ?? '',
  );
  const [amount, setAmount] = useState(isEdit ? String(initialRow.amount) : '');
  const [amountSource, setAmountSource] = useState(
    isEdit ? (initialRow.amountSource == null ? '' : String(initialRow.amountSource)) : '',
  );
  const [rateVndPerUnit, setRateVndPerUnit] = useState(
    isEdit ? (initialRow.rateVndPerUnit == null ? '' : String(initialRow.rateVndPerUnit)) : '',
  );
  // D354 vế iii: Dự-án default RỖNG (— Không gán —). Create không auto-select
  // affiliateOffers[0] nữa (trước-α+ là default; giờ là tùy chọn có ý thức).
  const [affiliateOfferId, setAffiliateOfferId] = useState<string>(
    isEdit && initialRow.affiliateOfferId != null ? String(initialRow.affiliateOfferId) : '',
  );
  const [destinationAccountId, setDestinationAccountId] = useState<string>(
    isEdit && initialRow.destinationAccountId != null ? String(initialRow.destinationAccountId) : '',
  );
  const [cid, setCid] = useState(isEdit ? (initialRow.cid ?? '') : '');
  const [note, setNote] = useState(isEdit ? (initialRow.note ?? '') : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // D354 vế ii · D356: local supplement cho treasuryAccounts prop — sub-modal
  // append vào đây khi FOUNDER tạo mới trong luồng. Không mutate prop.
  const [newAccounts, setNewAccounts] = useState<TreasuryAccountOpt[]>([]);
  const [showCreateAccountModal, setShowCreateAccountModal] = useState(false);

  const currencyId = useMemo(() => currencies.find((c) => c.code === currencyCode)?.id ?? null, [currencies, currencyCode]);

  // D354 vế ii · D356: merge prop list + local new. Filter active.
  const allAccounts = useMemo(
    () => [...treasuryAccounts, ...newAccounts].filter((a) => a.active),
    [treasuryAccounts, newAccounts],
  );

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

  function handleDestinationChange(v: string) {
    if (v === '__new__') {
      setShowCreateAccountModal(true);
      return;
    }
    setDestinationAccountId(v);
  }

  function handleAccountCreated(row: TreasuryAccountOpt) {
    setNewAccounts((prev) => [...prev, row]);
    setDestinationAccountId(String(row.id));
    setShowCreateAccountModal(false);
  }

  async function submit() {
    setError(null);
    if (!date) return setError('Ngày bắt buộc');
    if (!accountType) return setError('Loại TK bắt buộc');
    if (!currencyCode || currencyId == null) return setError('Đơn vị bắt buộc');
    if (!(amountN > 0)) return setError('Quỹ Ads (đích) phải > 0');
    // D354 vế ii: Nạp vào REQUIRED (thay chỗ Dự-án required cũ).
    if (!destinationAccountId) return setError('Nạp vào bắt buộc');
    if (amountSource !== '' && !(amountSourceN >= amountN)) return setError('Tiền Chuyển phải ≥ Quỹ Ads (phí không âm)');
    if (rateVndPerUnit !== '' && !(rateN > 0)) return setError('Rate phải > 0');

    setBusy(true);
    try {
      const url = isEdit ? `/api/treasury/topup/${initialRow.id}` : '/api/treasury/topup';
      const method = isEdit ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          // D354 vế iii: affiliateOfferId nay nullable — gửi null khi user chọn — Không gán —.
          affiliateOfferId: affiliateOfferId ? Number(affiliateOfferId) : null,
          destinationAccountId: Number(destinationAccountId),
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

  const headerText = isEdit ? `Sửa đợt nạp #${initialRow!.id}` : '+ Đợt nạp mới';
  const submitLabel = isEdit ? 'Cập nhật' : 'Lưu đợt nạp';

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/50"
      onClick={busy ? undefined : onClose}
    >
      <div
        className="card p-5 w-full mx-4"
        style={{ maxWidth: 680, background: 'var(--surface-panel)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-lg font-semibold">{headerText}</h3>
        </div>
        <div className="text-xs muted mb-4">
          Phí và TT VNĐ <b>không có ô nhập</b> — hiện tính sống. Rate là <b>giá mua</b>.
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
            <label className="text-xs muted block mb-1">Nạp vào * <span className="muted">(Nơi giữ tiền)</span></label>
            <select
              value={destinationAccountId}
              onChange={(e) => handleDestinationChange(e.target.value)}
              className="lp-input w-full"
            >
              <option value="">— Chọn nơi giữ tiền —</option>
              {allAccounts.map((a) => (
                <option key={a.id} value={String(a.id)}>
                  {a.name} ({a.kind})
                </option>
              ))}
              {/* D356 · Jason phán 05/09 Q86=(a) FOUNDER-only: option "+ Tạo mới"
                  render ONLY khi canCreateTreasuryAccount=true. Cho LEADER/STAFF
                  option KHÔNG xuất hiện — mô hình D198 hide-everything ở option
                  scope (không mờ, không tooltip). Server sàn K9b POST accounts
                  giữ FOUNDER checkApiRole — defense-in-depth. */}
              {canCreateTreasuryAccount && (
                <option value="__new__">+ Tạo mới nơi giữ tiền</option>
              )}
            </select>
          </div>
          <div>
            <label className="text-xs muted block mb-1">Dự án <span className="muted">(tuỳ chọn)</span></label>
            <select value={affiliateOfferId} onChange={(e) => setAffiliateOfferId(e.target.value)} className="lp-input w-full">
              <option value="">— Không gán —</option>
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
        <div className="p-3 mb-3 rounded-selector text-sm" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border-decorative)' }}>
          <div className="mb-1"><b>Phí (suy ra):</b> <span className="font-mono">{feeDerived == null ? '—' : `${feeDerived.toLocaleString()} ${currencyCode}`}</span></div>
          <div><b>TT VNĐ (suy ra · giá mua):</b> <span className="font-mono">{ttVndDerived == null ? '—' : `₫${Math.round(ttVndDerived).toLocaleString()}`}</span></div>
        </div>

        {error && (
          <div className="text-xs mb-3" style={{ color: 'var(--status-bad-fg)' }}>{error}</div>
        )}

        <div className="flex justify-end gap-2">
          <button className="lp-btn" onClick={onClose} disabled={busy}>Huỷ</button>
          <button className="lp-btn lp-btn-primary" onClick={submit} disabled={busy}>
            {busy ? '…' : submitLabel}
          </button>
        </div>
      </div>

      {/* D356 · Jason phán 05/09 Q86=(a): sub-modal chỉ mount khi FOUNDER+ đã bấm
          option "+ Tạo mới" (chỉ render được với FOUNDER · defense-in-depth khi
          canCreateTreasuryAccount=true kể cả nếu client bị bypass). Server K9b
          POST accounts giữ FOUNDER checkApiRole — bất kỳ bypass client nào cũng
          trả 403. */}
      {showCreateAccountModal && canCreateTreasuryAccount && (
        <CreateTreasuryAccountModal
          onCreated={handleAccountCreated}
          onClose={() => setShowCreateAccountModal(false)}
        />
      )}
    </div>
  );
}

// K-TOPUP-CRUD-α+ δ (D356 · D354 vế ii): inline sub-modal để tạo TreasuryAccount
// mới trong luồng nhập Topup — tránh phải rời form đi /treasury/accounts rồi quay
// lại. Server sàn K9b POST /api/treasury/accounts = checkApiRole('FOUNDER') giữ
// nguyên; client gate ở TopupFormModal.canCreateTreasuryAccount là mirror UX.
function CreateTreasuryAccountModal({
  onCreated,
  onClose,
}: {
  onCreated: (row: TreasuryAccountOpt) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const nm = name.trim();
    const kd = kind.trim();
    if (!nm) return setError('Tên bắt buộc');
    if (!kd) return setError('Loại bắt buộc');
    setBusy(true);
    try {
      const res = await fetch('/api/treasury/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nm, kind: kd }),
      });
      const j = await res.json();
      if (!j.ok) {
        // K9b unique constraint (workspaceId, kind, name) → 409 P2002.
        setError(j.error || 'Lỗi tạo nơi giữ tiền');
        return;
      }
      const row = j.row as { id: number; kind: string; name: string; active: boolean };
      onCreated({
        id: row.id,
        kind: row.kind,
        name: row.name,
        active: row.active ?? true,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/50"
      onClick={busy ? undefined : onClose}
    >
      <div
        className="card p-5 w-full mx-4"
        style={{ maxWidth: 460, background: 'var(--surface-panel)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-semibold mb-3">+ Tạo mới nơi giữ tiền</h3>
        <div className="text-xs muted mb-3">
          Tên hiển thị + loại. Có thể để trống ghi chú và sửa sau ở trang quản lý.
        </div>

        <div className="grid grid-cols-1 gap-3 mb-3">
          <div>
            <label className="text-xs muted block mb-1">Tên * <span className="muted">(ví dụ: Payoneer chính · BIN A · PIPO 1)</span></label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="lp-input w-full"
              maxLength={120}
              autoFocus
              placeholder="Payoneer chính"
            />
          </div>
          <div>
            <label className="text-xs muted block mb-1">Loại * <span className="muted">(gợi ý bên dưới, gõ tự do)</span></label>
            <input
              type="text"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="lp-input w-full"
              maxLength={32}
              list="treasury-account-kind-suggestions"
              placeholder="EWALLET"
            />
            <datalist id="treasury-account-kind-suggestions">
              {KIND_SUGGESTIONS.map((k) => <option key={k} value={k} />)}
            </datalist>
          </div>
        </div>

        {error && (
          <div className="text-xs mb-3" style={{ color: 'var(--status-bad-fg)' }}>{error}</div>
        )}

        <div className="flex justify-end gap-2">
          <button className="lp-btn" onClick={onClose} disabled={busy}>Huỷ</button>
          <button className="lp-btn lp-btn-primary" onClick={submit} disabled={busy}>
            {busy ? '…' : 'Tạo'}
          </button>
        </div>
      </div>
    </div>
  );
}
