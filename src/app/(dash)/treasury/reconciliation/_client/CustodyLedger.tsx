'use client';

// K9a · V1/V3 · sổ nhập số dư nơi giữ (D40 · D41 · D92b).
//
// FOUNDER+ mở cửa NHẬP (server chốt qua `requireCustodyWrite`). D92b: CẤM
// `prompt()`/`confirm()` — xoá xác nhận trong CHÍNH hàng đó (khuôn K4b
// `ContributionLedger`). Nơi giữ (`custodyKind` + `custodyName`) là TEXT TỰ DO
// (D41 · D90 · danh sách MỞ) — dropdown gợi ý 3 kind quen thuộc + `OTHER`,
// nhưng user tự do gõ.
//
// Chain-entry: lưu xong ⇒ hàng nhập tự mở lại, con trỏ về ô đầu (khuôn K4b).
// UPSERT theo (workspaceId, periodKey, custodyKind, custodyName, currencyId):
// đổi số dư ⇒ update dòng cũ, KHÔNG đẻ dòng mới (@@unique DB chặn cứng).

import { useMemo, useRef, useState } from 'react';
import { LedgerRowInputTr, useInRowDeleteConfirm } from '@/components/treasury/ledger/LedgerRowInput';

export type CustodyRow = {
  id: number;
  periodKey: string;
  custodyKind: string;
  custodyName: string;
  amount: string;
  currencyId: number;
  currencyCode: string;
  note: string | null;
  enteredByUserId: number | null;
  createdAt: string;
  updatedAt: string;
};

type CurrencyOpt = { id: number; code: string; name: string; decimals: number };

type Props = {
  rows: CustodyRow[];
  currencies: CurrencyOpt[];
  canWrite: boolean;
  defaultPeriodKey: string;
  writeWorkspaceId: number | null;
  onChange: (rows: CustodyRow[]) => void;
};

// Gợi ý 3 kind KHỚP phương trình (a)(b)(c) + GAds (d thường tự đọc) + OTHER.
// Danh sách MỞ (D41) — user có thể gõ giá trị khác vào input; đây chỉ là dropdown.
const KIND_SUGGEST: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'USDT_WALLET', label: 'USDT ví (a)' },
  { value: 'AGENCY', label: 'Google Agency (b)' },
  { value: 'VCC_PROVIDER', label: 'VCC Provider (c)' },
  { value: 'GADS_ACCOUNT', label: 'GAds account (thường tự đọc balance)' },
  { value: 'OTHER', label: 'Khác' },
];

export default function CustodyLedger({
  rows,
  currencies,
  canWrite,
  defaultPeriodKey,
  writeWorkspaceId,
  onChange,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [periodKey, setPeriodKey] = useState<string>(defaultPeriodKey);
  const [custodyKind, setCustodyKind] = useState<string>('USDT_WALLET');
  const [custodyName, setCustodyName] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [currencyId, setCurrencyId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  const currencyById = useMemo(() => {
    const m = new Map<number, CurrencyOpt>();
    for (const c of currencies) m.set(c.id, c);
    return m;
  }, [currencies]);

  const del = useInRowDeleteConfirm();

  function openAddRow() {
    if (!canWrite || writeWorkspaceId == null) return;
    setPeriodKey(defaultPeriodKey);
    setCustodyKind('USDT_WALLET');
    setCustodyName('');
    setAmount('');
    setCurrencyId(currencies[0]?.id ? String(currencies[0].id) : '');
    setNote('');
    setError(null);
    setAdding(true);
  }
  function cancelAddRow() { setAdding(false); setError(null); }

  async function submitAddRow() {
    setError(null);
    if (!/^\d{4}-\d{2}$/.test(periodKey)) { setError('periodKey "YYYY-MM"'); return; }
    if (!custodyKind.trim()) { setError('Nhập loại nơi giữ'); return; }
    if (!custodyName.trim()) { setError('Nhập tên nơi giữ'); return; }
    const amountN = Number(String(amount).replace(/[,\s]/g, ''));
    if (!(amountN > 0)) { setError('Số dư phải > 0'); return; }
    const cid = Number(currencyId);
    if (!Number.isFinite(cid) || cid <= 0) { setError('Chọn đơn vị'); return; }

    setBusy(true);
    try {
      const res = await fetch('/api/treasury/custody', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodKey,
          custodyKind: custodyKind.trim(),
          custodyName: custodyName.trim(),
          amount: amountN,
          currencyId: cid,
          note: note || null,
        }),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      // Server UPSERT: có thể là dòng mới HOẶC update dòng cũ cùng khoá.
      const returned = j.row as {
        id: number; periodKey: string; custodyKind: string; custodyName: string;
        amount: string; currencyId: number; currency: { id: number; code: string; decimals: number };
        note: string | null; enteredByUserId: number | null;
        createdAt: string; updatedAt: string;
      };
      const normalized: CustodyRow = {
        id: returned.id,
        periodKey: returned.periodKey,
        custodyKind: returned.custodyKind,
        custodyName: returned.custodyName,
        amount: String(returned.amount),
        currencyId: returned.currencyId,
        currencyCode: returned.currency.code,
        note: returned.note,
        enteredByUserId: returned.enteredByUserId,
        createdAt: returned.createdAt,
        updatedAt: returned.updatedAt,
      };
      // Chain-entry: gộp/thay theo id · giữ dòng khác nguyên vẹn.
      const otherRows = rows.filter((r) => r.id !== normalized.id);
      onChange([normalized, ...otherRows]);
      setAmount('');
      setCustodyName('');
      setNote('');
      queueMicrotask(() => firstRef.current?.focus());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function performDelete(id: number) {
    setError(null);
    await del.doDelete(id, async () => {
      const res = await fetch(`/api/treasury/custody/${id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Lỗi xoá');
      onChange(rows.filter((r) => r.id !== id));
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }

  return (
    <div className="th-ledger">
      <div className="th-ledger-head">
        <div className="th-ledger-summary">
          <span className="th-ledger-summary-count">{rows.length} snapshot</span>
        </div>
        {canWrite && !adding && (
          <button
            type="button"
            className="th-btn-mini th-btn-primary"
            onClick={openAddRow}
            disabled={writeWorkspaceId == null || currencies.length === 0}
            title={writeWorkspaceId == null ? 'Không xác định được workspace' : 'Nhập số dư nơi giữ'}
          >
            + Nhập số dư
          </button>
        )}
        {!canWrite && (
          <span className="text-xs muted" title="D40 · nhập số dư = FOUNDER+">
            Chỉ FOUNDER+ nhập được (D40)
          </span>
        )}
      </div>

      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 90 }}>Kỳ</th>
              <th style={{ width: 140 }}>Loại</th>
              <th>Tên nơi giữ</th>
              <th style={{ width: 140, textAlign: 'right' }}>Số dư</th>
              <th style={{ width: 90 }}>Đơn vị</th>
              <th>Ghi chú</th>
              <th style={{ width: 88 }}></th>
            </tr>
          </thead>
          <tbody>
            {adding && (
              <LedgerRowInputTr
                colCount={7}
                onSubmit={submitAddRow}
                onCancel={cancelAddRow}
                busy={busy}
                error={error}
                firstInputRef={firstRef}
              >
                <td>
                  <input
                    ref={firstRef as React.RefObject<HTMLInputElement>}
                    type="text"
                    value={periodKey}
                    onChange={(e) => setPeriodKey(e.target.value)}
                    className="lp-input w-full"
                    placeholder="YYYY-MM"
                    pattern="\d{4}-\d{2}"
                    disabled={busy}
                  />
                </td>
                <td>
                  <select
                    value={custodyKind}
                    onChange={(e) => setCustodyKind(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy}
                  >
                    {KIND_SUGGEST.map((k) => (
                      <option key={k.value} value={k.value}>{k.label}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="text"
                    value={custodyName}
                    onChange={(e) => setCustodyName(e.target.value)}
                    className="lp-input w-full"
                    placeholder="VD: Binance USDT #1"
                    maxLength={120}
                    disabled={busy}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    step="0.000001"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="lp-input w-full"
                    style={{ textAlign: 'right' }}
                    placeholder="0"
                    disabled={busy}
                  />
                </td>
                <td>
                  <select
                    value={currencyId}
                    onChange={(e) => setCurrencyId(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy}
                  >
                    <option value="">—</option>
                    {currencies.map((c) => (
                      <option key={c.id} value={c.id}>{c.code}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="lp-input w-full"
                    placeholder="Ghi chú (tuỳ chọn)"
                    disabled={busy}
                  />
                </td>
                <td>
                  <div className="th-ledger-actions">
                    <button type="button" className="th-btn-mini th-btn-primary" onClick={submitAddRow} disabled={busy}>
                      {busy ? '…' : 'Lưu (Enter)'}
                    </button>
                    <button type="button" className="th-btn-mini" onClick={cancelAddRow} disabled={busy}>
                      Huỷ (Esc)
                    </button>
                  </div>
                </td>
              </LedgerRowInputTr>
            )}

            {rows.length === 0 && !adding && (
              <tr>
                <td colSpan={7} className="th-ledger-empty">
                  Chưa nhập số dư nơi giữ nào. FOUNDER+ mở nút <b>+ Nhập số dư</b> ở trên.
                </td>
              </tr>
            )}

            {rows.map((r) => {
              const isConfirming = del.confirmingId === r.id;
              const isDeleting = del.deletingId === r.id;
              if (isConfirming) {
                return (
                  <tr key={r.id} className="th-ledger-confirm-row">
                    <td colSpan={7}>
                      <div className="th-ledger-confirm-inner">
                        <span className="th-ledger-confirm-msg">
                          Xoá snapshot này? ({r.periodKey} · {r.custodyName} · {r.amount} {r.currencyCode})
                        </span>
                        <div className="th-ledger-actions">
                          <button type="button" className="th-btn-mini th-btn-danger" onClick={() => performDelete(r.id)} disabled={isDeleting}>
                            {isDeleting ? '…' : 'Xoá'}
                          </button>
                          <button type="button" className="th-btn-mini" onClick={del.cancel} disabled={isDeleting}>
                            Huỷ
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              }
              const curCode = r.currencyCode || currencyById.get(r.currencyId)?.code || '?';
              const kindLabel = KIND_SUGGEST.find((k) => k.value === r.custodyKind)?.label ?? r.custodyKind;
              return (
                <tr key={r.id}>
                  <td>{r.periodKey}</td>
                  <td>{kindLabel}</td>
                  <td>{r.custodyName}</td>
                  <td style={{ textAlign: 'right' }}>{Number(r.amount).toLocaleString('en-US')}</td>
                  <td>{curCode}</td>
                  <td>{r.note || ''}</td>
                  <td>
                    {canWrite && (
                      <button type="button" className="th-btn-mini" onClick={() => del.askDelete(r.id)}>
                        Xoá
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
