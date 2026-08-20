'use client';

// K9b · V6-B · sổ CHUYỂN TIỀN 2 CHÂN (TreasuryTransfer) — khuôn K4b + K9a CustodyLedger
// (D32 nhịp 2 · D40 · D42 · D92b).
//
// FOUNDER+ (checkApiRole('FOUNDER')). D92b CẤM prompt/confirm. D42 phí 2 dạng:
//   (a) fee + feeCurrency = tách khoản khi biết
//   (b) NULL = chỉ tổng chênh lệch (phí suy từ compute-fx-diff)
// rate NULL nếu currencyOut == currencyIn (không FX); bắt buộc khi khác.

import { useMemo, useRef, useState } from 'react';
import { LedgerRowInputTr, useInRowDeleteConfirm } from '@/components/treasury/ledger/LedgerRowInput';
import type { TreasuryAccountRow } from './TreasuryAccountLedger';

export type TreasuryTransferRow = {
  id: number;
  date: string; // ISO
  fromAccount: { id: number; kind: string; name: string };
  toAccount: { id: number; kind: string; name: string };
  amountOut: string;
  currencyOut: string;
  amountIn: string;
  currencyIn: string;
  fee: string | null;
  feeCurrency: string | null;
  rate: string | null;
  note: string | null;
};

type Props = {
  rows: TreasuryTransferRow[];
  accounts: TreasuryAccountRow[]; // active accounts để chọn from/to
  canWrite: boolean;
  onChange: (rows: TreasuryTransferRow[]) => void;
};

function todayIso(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export default function TreasuryTransferLedger({ rows, accounts, canWrite, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState<string>(todayIso());
  const [fromId, setFromId] = useState<string>('');
  const [toId, setToId] = useState<string>('');
  const [amountOut, setAmountOut] = useState<string>('');
  const [currencyOut, setCurrencyOut] = useState<string>('VND');
  const [amountIn, setAmountIn] = useState<string>('');
  const [currencyIn, setCurrencyIn] = useState<string>('USDT');
  const [fee, setFee] = useState<string>('');
  const [feeCurrency, setFeeCurrency] = useState<string>('');
  const [rate, setRate] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  const del = useInRowDeleteConfirm();

  const activeAccounts = useMemo(() => accounts.filter((a) => a.active), [accounts]);

  function openAddRow() {
    if (!canWrite || activeAccounts.length < 2) return;
    setDate(todayIso());
    setFromId(activeAccounts[0]?.id ? String(activeAccounts[0].id) : '');
    setToId(activeAccounts[1]?.id ? String(activeAccounts[1].id) : '');
    setAmountOut('');
    setCurrencyOut('VND');
    setAmountIn('');
    setCurrencyIn('USDT');
    setFee('');
    setFeeCurrency('');
    setRate('');
    setNote('');
    setError(null);
    setAdding(true);
    queueMicrotask(() => firstRef.current?.focus());
  }
  function cancelAddRow() { setAdding(false); setError(null); }

  async function submitAddRow() {
    setError(null);
    const from = Number(fromId);
    const to = Number(toId);
    if (!(from > 0)) { setError('Chọn nơi giữ NGUỒN'); return; }
    if (!(to > 0)) { setError('Chọn nơi giữ ĐÍCH'); return; }
    if (from === to) { setError('NGUỒN và ĐÍCH phải khác nhau'); return; }
    const outN = Number(String(amountOut).replace(/[,\s]/g, ''));
    const inN = Number(String(amountIn).replace(/[,\s]/g, ''));
    if (!(outN > 0)) { setError('Số ra phải > 0'); return; }
    if (!(inN > 0)) { setError('Số vào phải > 0'); return; }
    const co = currencyOut.trim().toUpperCase();
    const ci = currencyIn.trim().toUpperCase();
    if (!co || !ci) { setError('Nhập đơn vị'); return; }

    const body: Record<string, unknown> = {
      date, fromAccountId: from, toAccountId: to,
      amountOut: outN, currencyOut: co,
      amountIn: inN, currencyIn: ci,
      note: note || null,
    };
    // D42 · fee optional; có thì cần feeCurrency.
    if (fee.trim() !== '') {
      const fN = Number(String(fee).replace(/[,\s]/g, ''));
      if (!(fN > 0)) { setError('Phí phải > 0 (hoặc bỏ trống)'); return; }
      body.fee = fN;
      body.feeCurrency = feeCurrency.trim().toUpperCase() || co;
    }
    // rate BẮT BUỘC khi currency khác; CẤM khi giống.
    if (co !== ci) {
      const rN = Number(String(rate).replace(/[,\s]/g, ''));
      if (!(rN > 0)) { setError('Rate phải > 0 khi đơn vị khác'); return; }
      body.rate = rN;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/treasury/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = await res.json();
      if (!j.ok) { setError(j.error || 'Lỗi'); return; }
      const returned = j.row as TreasuryTransferRow;
      onChange([returned, ...rows]);
      setAmountOut('');
      setAmountIn('');
      setFee('');
      setRate('');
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
      const res = await fetch(`/api/treasury/transfers/${id}`, { method: 'DELETE' });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Lỗi xoá');
      onChange(rows.filter((r) => r.id !== id));
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }

  const accountLabel = (a: { kind: string; name: string }): string => `${a.kind} · ${a.name}`;

  return (
    <div className="th-ledger">
      <div className="th-ledger-head">
        <div className="th-ledger-summary">
          <span className="th-ledger-summary-count">{rows.length} chuyển tiền</span>
        </div>
        {canWrite && !adding && (
          <button
            type="button"
            className="th-btn-mini th-btn-primary"
            onClick={openAddRow}
            disabled={activeAccounts.length < 2}
            title={activeAccounts.length < 2 ? 'Cần ≥ 2 nơi giữ (thêm ở tab NƠI GIỮ)' : 'Thêm chuyển tiền'}
          >
            + Thêm chuyển tiền
          </button>
        )}
        {!canWrite && (
          <span className="text-xs muted" title="D40 · FOUNDER+">Chỉ FOUNDER+ (D40)</span>
        )}
      </div>

      {error && !adding && (
        <div className="text-xs text-data-neg" style={{ padding: '4px 8px' }}>{error}</div>
      )}

      <div className="th-ledger-table-wrap">
        <table className="th-ledger-table">
          <thead>
            <tr>
              <th style={{ width: 100 }}>Ngày</th>
              <th>NGUỒN</th>
              <th>ĐÍCH</th>
              <th style={{ width: 140, textAlign: 'right' }}>Số ra</th>
              <th style={{ width: 140, textAlign: 'right' }}>Số vào</th>
              <th style={{ width: 100 }}>Phí</th>
              <th style={{ width: 120, textAlign: 'right' }}>Rate</th>
              <th>Ghi chú</th>
              <th style={{ width: 88 }}></th>
            </tr>
          </thead>
          <tbody>
            {adding && (
              <LedgerRowInputTr
                colCount={9}
                onSubmit={submitAddRow}
                onCancel={cancelAddRow}
                busy={busy}
                error={error}
                firstInputRef={firstRef}
              >
                <td>
                  <input
                    ref={firstRef as React.RefObject<HTMLInputElement>}
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="lp-input w-full"
                    disabled={busy}
                  />
                </td>
                <td>
                  <select value={fromId} onChange={(e) => setFromId(e.target.value)} className="lp-input w-full" disabled={busy}>
                    <option value="">— chọn —</option>
                    {activeAccounts.map((a) => <option key={a.id} value={a.id}>{accountLabel(a)}</option>)}
                  </select>
                </td>
                <td>
                  <select value={toId} onChange={(e) => setToId(e.target.value)} className="lp-input w-full" disabled={busy}>
                    <option value="">— chọn —</option>
                    {activeAccounts.map((a) => <option key={a.id} value={a.id}>{accountLabel(a)}</option>)}
                  </select>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input type="number" step="0.000001" value={amountOut} onChange={(e) => setAmountOut(e.target.value)} className="lp-input" style={{ textAlign: 'right', flex: 1 }} placeholder="0" disabled={busy} />
                    <input type="text" value={currencyOut} onChange={(e) => setCurrencyOut(e.target.value)} className="lp-input" style={{ width: 60 }} maxLength={16} disabled={busy} />
                  </div>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input type="number" step="0.000001" value={amountIn} onChange={(e) => setAmountIn(e.target.value)} className="lp-input" style={{ textAlign: 'right', flex: 1 }} placeholder="0" disabled={busy} />
                    <input type="text" value={currencyIn} onChange={(e) => setCurrencyIn(e.target.value)} className="lp-input" style={{ width: 60 }} maxLength={16} disabled={busy} />
                  </div>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input type="number" step="0.000001" value={fee} onChange={(e) => setFee(e.target.value)} className="lp-input" style={{ textAlign: 'right', flex: 1 }} placeholder="(bỏ trống nếu chưa biết)" disabled={busy} title="D42 · phí 2 dạng" />
                    <input type="text" value={feeCurrency} onChange={(e) => setFeeCurrency(e.target.value)} className="lp-input" style={{ width: 60 }} maxLength={16} disabled={busy} placeholder={currencyOut} />
                  </div>
                </td>
                <td>
                  <input type="number" step="0.00000001" value={rate} onChange={(e) => setRate(e.target.value)} className="lp-input w-full" style={{ textAlign: 'right' }} placeholder={currencyOut === currencyIn ? '—' : '0'} disabled={busy || currencyOut === currencyIn} title={currencyOut === currencyIn ? 'CẤM rate khi cùng đơn vị' : 'Rate BẮT BUỘC khi đơn vị khác'} />
                </td>
                <td>
                  <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="lp-input w-full" disabled={busy} placeholder="Ghi chú" />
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
                <td colSpan={9} className="th-ledger-empty">
                  Chưa có chuyển tiền nào. FOUNDER+ mở nút <b>+ Thêm chuyển tiền</b> ở trên.
                </td>
              </tr>
            )}

            {rows.map((r) => {
              const isConfirming = del.confirmingId === r.id;
              const isDeleting = del.deletingId === r.id;
              if (isConfirming) {
                return (
                  <tr key={r.id} className="th-ledger-confirm-row">
                    <td colSpan={9}>
                      <div className="th-ledger-confirm-inner">
                        <span className="th-ledger-confirm-msg">
                          Xoá chuyển tiền này? ({r.date.slice(0, 10)} · {accountLabel(r.fromAccount)} → {accountLabel(r.toAccount)} · {r.amountOut} {r.currencyOut})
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
              return (
                <tr key={r.id}>
                  <td>{r.date.slice(0, 10)}</td>
                  <td>{accountLabel(r.fromAccount)}</td>
                  <td>{accountLabel(r.toAccount)}</td>
                  <td style={{ textAlign: 'right' }}>{Number(r.amountOut).toLocaleString('en-US')} {r.currencyOut}</td>
                  <td style={{ textAlign: 'right' }}>{Number(r.amountIn).toLocaleString('en-US')} {r.currencyIn}</td>
                  <td>{r.fee != null ? `${Number(r.fee).toLocaleString('en-US')} ${r.feeCurrency ?? ''}` : <span className="muted">—</span>}</td>
                  <td style={{ textAlign: 'right' }}>{r.rate != null ? Number(r.rate).toLocaleString('en-US', { maximumFractionDigits: 8 }) : <span className="muted">—</span>}</td>
                  <td>{r.note || ''}</td>
                  <td>
                    {canWrite && (
                      <button type="button" className="th-btn-mini th-btn-danger" onClick={() => del.askDelete(r.id)}>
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
