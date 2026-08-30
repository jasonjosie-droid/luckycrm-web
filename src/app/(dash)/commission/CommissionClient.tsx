'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import CommissionEntryForm from '@/components/commission/CommissionEntryForm';
import { Icon } from '@/components/shell/icons';

type Recent = {
  id: number;
  entryDate: string;
  // L-4 N2 · earnedMonth = KỲ PHÁT SINH ("YYYY-MM"), the accounting bucket.
  earnedMonth: string;
  // L-4 N2 · receivedAt = ngày thực nhận (nullable). null = chưa nhận.
  receivedAt: string | null;
  // L-4 N4 · status = PENDING | APPROVED | DECLINED | RECEIVED.
  status: string;
  backfilled: boolean;
  offerName: string;
  network: string | null;
  landingDomain: string;
  grossAmount: number;
  currency: string;
  // K3b V1/V4 · 3 cột SoT — currencyId (FK Currency K3a), saleRateVnd + soldAt.
  currencyId: number | null;
  currencyCode: string | null;
  saleRateVnd: number | null;
  soldAt: string | null;
  matchedCid: string | null;
  importSource: string;
  createdAt: string;
  notes: string | null;
};

// L-4 N4 · offer-level rollup with two revenue columns.
//   totalReceived = sum(grossAmount) for status=RECEIVED only (chia tiền dùng cột này)
//   totalPending  = sum(grossAmount) for status IN (RECEIVED, PENDING, APPROVED) (dự kiến)
type OfferSummary = {
  offerId: number;
  offerName: string;
  network: string | null;
  currency: string;
  totalReceived: number;
  totalPending: number;
  entries: number;
};

type PreviewResult = {
  ok: boolean;
  dryRun?: boolean;
  rowCount?: number;
  errorCount?: number;
  errors?: Array<{ row: number; error: string }>;
  preview?: Array<{ date: string; offerName: string; grossAmount: number; currency: string; matchedCid: string | null }>;
  summary?: { total: number; byCurrency: Record<string, number>; byOffer: Record<string, number> };
  totalRows?: number;
  imported?: number;
  skipped?: number;
  offersCreated?: string[];
  error?: string;
};

export default function CommissionClient({
  recent,
  offerSummary,
  // L-4 MED-1 · true for LEADER/FOUNDER/SYSTEM. false → hide manual entry form
  // (backend already 403s at /api/commission/manual; this just cleans the UX).
  canManualEntry,
  // K3b V3 · D85 · true cho FOUNDER+/SYSTEM. Ẩn tick + nút "Bán N dòng" nếu false;
  // server vẫn 403 ở /api/commission/bulk-sell.
  canBulkSell,
  // K3b V6-f · D-gate: số dòng có `currencyId=NULL` — hiện banner cảnh báo.
  unresolvedCount,
  // K4a-REMIND (2026-08-30) · counter chống-im-lặng · số dòng PENDING chưa điền
  // expectedAt. LEADER+ thấy (D226 khuôn); STAFF nhận 0 từ server (page.tsx gate).
  pendingMissingExpectedCount,
}: {
  recent: Recent[];
  offerSummary: OfferSummary[];
  canManualEntry: boolean;
  canBulkSell: boolean;
  unresolvedCount: number;
  pendingMissingExpectedCount: number;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Sheets sync state
  const [sheetInput, setSheetInput] = useState('');
  const [sheetRange, setSheetRange] = useState('A:G');
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetResult, setSheetResult] = useState<{
    ok: boolean; dryRun?: boolean; sheetId?: string; error?: string;
    imported?: number; skipped?: number; parsedRows?: number;
    offersCreated?: string[]; errors?: Array<{ row: number; error: string }>;
    summary?: { total: number; byCurrency: Record<string, number>; byOffer: Record<string, number> };
  } | null>(null);

  // K3b V3/V4 · Bulk-sell state — tick N dòng CÙNG MỘT ĐƠN VỊ + form ngày bán + tỷ giá.
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [sellSoldAt, setSellSoldAt] = useState('');
  const [sellRateVnd, setSellRateVnd] = useState('');
  const [sellBusy, setSellBusy] = useState(false);
  const [sellError, setSellError] = useState<string | null>(null);

  // K3b V7c · D91 · Cửa sửa RIÊNG · 2 bước · retype tỷ giá (không OK-lần-hai).
  const [editRow, setEditRow] = useState<Recent | null>(null);
  const [editStep, setEditStep] = useState<1 | 2>(1);
  const [editSoldAt, setEditSoldAt] = useState('');
  const [editRate, setEditRate] = useState('');
  const [editConfirmRate, setEditConfirmRate] = useState(''); // V7c · gõ lại RATE MỚI (không OK)
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  function openEdit(r: Recent) {
    setEditRow(r);
    setEditStep(1);
    setEditSoldAt((r.soldAt || '').slice(0, 10));
    setEditRate(r.saleRateVnd != null ? String(r.saleRateVnd) : '');
    setEditConfirmRate('');
    setEditError(null);
  }
  function closeEdit() {
    setEditRow(null);
    setEditStep(1);
    setEditSoldAt('');
    setEditRate('');
    setEditConfirmRate('');
    setEditError(null);
  }

  async function submitEdit() {
    if (!editRow) return;
    setEditError(null);
    const rate = Number(editRate);
    const confirm = Number(editConfirmRate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editSoldAt)) { setEditError('Ngày bán YYYY-MM-DD'); return; }
    if (!Number.isFinite(rate) || rate <= 0) { setEditError('Tỷ giá mới phải > 0'); return; }
    if (!Number.isFinite(confirm) || confirm !== rate) { setEditError('V7c · phải gõ LẠI đúng tỷ giá mới ở ô xác nhận'); return; }
    setEditBusy(true);
    try {
      const res = await fetch('/api/commission/edit-sale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryId: editRow.id,
          soldAt: editSoldAt,
          saleRateVnd: rate,
          confirmRate: confirm,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setEditError(String(data.error || 'unknown'));
      } else {
        closeEdit();
        setTimeout(() => router.refresh(), 400);
      }
    } catch (err) {
      setEditError(String((err as Error).message));
    } finally {
      setEditBusy(false);
    }
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // E9 (client-side hint) · Chặn CHÍNH ở server, nhưng UI báo sớm để đỡ round-trip.
  const selectedRows = recent.filter((r) => selectedIds.has(r.id));
  const selectedCurrencyIds = new Set(selectedRows.map((r) => r.currencyId));
  const selectedCurrencyMixed = selectedCurrencyIds.size > 1;
  const selectedHasNull = selectedCurrencyIds.has(null);
  const selectedCurrencyCode =
    selectedRows.length > 0 && !selectedCurrencyMixed && !selectedHasNull
      ? (selectedRows[0].currencyCode ?? selectedRows[0].currency)
      : null;

  async function submitBulkSell() {
    setSellError(null);
    if (selectedIds.size === 0) { setSellError('Chưa tick dòng nào'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sellSoldAt)) { setSellError('Ngày bán YYYY-MM-DD'); return; }
    const rate = Number(sellRateVnd);
    if (!Number.isFinite(rate) || rate <= 0) { setSellError('Tỷ giá phải > 0'); return; }
    if (selectedHasNull) { setSellError('Có dòng chưa gán đơn vị (currencyId=NULL) — không bán được'); return; }
    if (selectedCurrencyMixed) { setSellError('E9 · Tick chứa nhiều đơn vị — chỉ bán được các dòng CÙNG MỘT đơn vị/lần'); return; }
    setSellBusy(true);
    try {
      const res = await fetch('/api/commission/bulk-sell', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entryIds: [...selectedIds],
          soldAt: sellSoldAt,
          saleRateVnd: rate,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        setSellError(String(data.error || 'unknown'));
      } else {
        setSelectedIds(new Set());
        setSellSoldAt('');
        setSellRateVnd('');
        setTimeout(() => router.refresh(), 400);
      }
    } catch (err) {
      setSellError(String((err as Error).message));
    } finally {
      setSellBusy(false);
    }
  }

  async function upload(dryRun: boolean) {
    if (!selectedFile) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      if (dryRun) fd.append('dryRun', '1');
      const res = await fetch('/api/commission/import', { method: 'POST', body: fd });
      const data = (await res.json()) as PreviewResult;
      setPreview(data);
      if (!dryRun && data.ok) {
        setTimeout(() => router.refresh(), 800);
      }
    } catch (err) {
      setPreview({ ok: false, error: String((err as Error).message) });
    } finally {
      setBusy(false);
    }
  }

  async function syncSheet(dryRun: boolean) {
    if (!sheetInput) return;
    setSheetBusy(true);
    setSheetResult(null);
    try {
      const res = await fetch('/api/commission/sheets/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheetIdOrUrl: sheetInput, range: sheetRange, dryRun }),
      });
      const data = await res.json();
      setSheetResult(data);
      if (!dryRun && data.ok) {
        setTimeout(() => router.refresh(), 800);
      }
    } catch (err) {
      setSheetResult({ ok: false, error: String((err as Error).message) });
    } finally {
      setSheetBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Import section */}
      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-3">Import XLSX</h2>
        <div className="text-xs muted mb-3">
          Format cột (case-insensitive): <code>date, offer_name, gross_amount, currency</code> (required),
          <code>network, matched_cid, notes</code> (optional).
          Auto-dedup theo hash(date + offer + amount + cid).
          {' '}<a href="/api/commission/template" className="underline">Download template</a>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
            className="lp-input"
            style={{ maxWidth: 400 }}
          />
          <button
            className="lp-btn"
            onClick={() => upload(true)}
            disabled={!selectedFile || busy}
          >
            {busy ? '…' : 'Preview'}
          </button>
          <button
            className="lp-btn lp-btn-primary"
            onClick={() => upload(false)}
            disabled={!selectedFile || busy}
          >
            {busy ? 'Importing…' : 'Import'}
          </button>
        </div>

        {preview && (
          <div className="mt-4 p-3 rounded" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
            {preview.ok ? (
              <>
                {preview.dryRun ? (
                  <div className="text-sm">
                    <div><b>Preview:</b> {preview.rowCount} valid rows, {preview.errorCount} errors</div>
                    {preview.summary && (
                      <div className="mt-2">
                        By currency: {Object.entries(preview.summary.byCurrency).map(([c, v]) => `${c}: ${v.toLocaleString()}`).join(' · ')}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-sm">
                    Imported <b>{preview.imported}</b> · Skipped {preview.skipped} · Total rows {preview.totalRows}
                    {preview.offersCreated && preview.offersCreated.length > 0 && (
                      <div className="mt-1 muted text-xs">New offers: {preview.offersCreated.join(', ')}</div>
                    )}
                  </div>
                )}
                {preview.errors && preview.errors.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs muted">Errors ({preview.errors.length})</summary>
                    <ul className="text-xs mt-1">
                      {preview.errors.slice(0, 10).map((e, i) => (
                        <li key={i}>Row {e.row}: {e.error}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            ) : (
              <div className="text-sm" style={{ color: 'var(--status-bad-fg)' }}>Error: {preview.error || 'unknown'}</div>
            )}
          </div>
        )}
      </div>

      {/* L-4 v9 (2026-08-05) · Manual commission entry form.
          IA/N1b-2 V0 (2026-08-12): form tách sang @/components/commission/CommissionEntryForm
          để tab Commission ở /affiliate-offers/[id] tái dùng cùng component (§4.5g chốt 3
          — luật mẹ [[second-copy-always-drifts]] · KT/K2b đổi tên route).
          MED-1 (2026-08-05) · LEADER+ only. Server 403s otherwise; hide UI too. */}
      {canManualEntry && (
      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-3">Nhập tay 1 dòng commission</h2>
        <div className="text-xs muted mb-3">
          Dùng khi XLSX chưa có dòng đó, hoặc cần chỉnh 1 dòng lẻ (đối tác net-7,
          truy thu kỳ cũ, correction). Nhập tay = <code>importSource: MANUAL</code>.
        </div>
        <CommissionEntryForm />
      </div>
      )}

      {/* Google Sheets sync */}
      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-3">Sync từ Google Sheets</h2>
        <div className="text-xs muted mb-3">
          Paste sheet URL hoặc ID. Sheet cần public (Anyone with link → Viewer) hoặc chia sẻ với service account.
          Header row cần các cột: <code>date, offer_name, gross_amount, currency</code> (tolerant alias: entry_date/offer/amount/ccy/network/cid/notes).
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <input
            type="text"
            placeholder="https://docs.google.com/spreadsheets/d/… hoặc sheet ID"
            value={sheetInput}
            onChange={(e) => setSheetInput(e.target.value)}
            className="lp-input"
            style={{ minWidth: 380 }}
          />
          <input
            type="text"
            placeholder="Range (A:G)"
            value={sheetRange}
            onChange={(e) => setSheetRange(e.target.value)}
            className="lp-input"
            style={{ maxWidth: 100 }}
          />
          <button
            className="lp-btn"
            onClick={() => syncSheet(true)}
            disabled={!sheetInput || sheetBusy}
          >
            {sheetBusy ? '…' : 'Preview'}
          </button>
          <button
            className="lp-btn lp-btn-primary"
            onClick={() => syncSheet(false)}
            disabled={!sheetInput || sheetBusy}
          >
            {sheetBusy ? 'Syncing…' : 'Sync now'}
          </button>
        </div>
        {sheetResult && (
          <div className="mt-4 p-3 rounded" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
            {sheetResult.ok ? (
              <div className="text-sm">
                {sheetResult.dryRun ? (
                  <div>
                    <div><b>Preview:</b> {sheetResult.summary?.total ?? 0} valid rows, {sheetResult.errors?.length ?? 0} errors · sheetId <code>{sheetResult.sheetId}</code></div>
                    {sheetResult.summary?.byCurrency && (
                      <div className="mt-2">By currency: {Object.entries(sheetResult.summary.byCurrency).map(([c, v]) => `${c}: ${v.toLocaleString()}`).join(' · ')}</div>
                    )}
                  </div>
                ) : (
                  <div>
                    Imported <b>{sheetResult.imported}</b> · Skipped {sheetResult.skipped} · Parsed {sheetResult.parsedRows}
                    {sheetResult.offersCreated && sheetResult.offersCreated.length > 0 && (
                      <div className="mt-1 muted text-xs">New offers: {sheetResult.offersCreated.join(', ')}</div>
                    )}
                  </div>
                )}
                {sheetResult.errors && sheetResult.errors.length > 0 && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs muted">Errors ({sheetResult.errors.length})</summary>
                    <ul className="text-xs mt-1">
                      {sheetResult.errors.slice(0, 10).map((e, i) => (
                        <li key={i}>Row {e.row}: {e.error}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ) : (
              <div className="text-sm" style={{ color: 'var(--status-bad-fg)' }}>Error: {sheetResult.error || 'unknown'}</div>
            )}
          </div>
        )}
      </div>

      {/* Offer summary */}
      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-3">Offers ({offerSummary.length})</h2>
        {offerSummary.length === 0 ? (
          <div className="muted text-sm">Chưa có commission nào. Import XLSX ở trên.</div>
        ) : (
          <>
            <table className="lp-table hidden md:table">
              <thead>
                <tr>
                  <th>Offer</th>
                  <th>Network</th>
                  <th>Currency</th>
                  {/* L-4 N4 · Two revenue columns. "đã nhận" = chia tiền chỉ dùng cột này. */}
                  <th className="text-right" title="RECEIVED only — chia tiền Founder dùng cột này">Lãi (đã nhận)</th>
                  <th className="text-right" title="RECEIVED + PENDING + APPROVED — quan sát trạng thái">Lãi (gồm dự kiến)</th>
                  <th className="text-right">Entries</th>
                </tr>
              </thead>
              <tbody>
                {offerSummary.map((o) => (
                  <tr key={`${o.offerId}-${o.currency}`}>
                    <td className="font-medium">{o.offerName}</td>
                    <td className="muted text-xs">{o.network || '—'}</td>
                    <td className="font-mono">{o.currency}</td>
                    <td className="font-mono text-right">{o.totalReceived.toLocaleString()}</td>
                    <td className="font-mono text-right">
                      {o.totalPending.toLocaleString()}
                      {o.totalPending > o.totalReceived && (
                        <span
                          className="ml-1 text-xs muted"
                          title={`+${(o.totalPending - o.totalReceived).toLocaleString()} chưa nhận (PENDING/APPROVED)`}
                        >
                          (+{(o.totalPending - o.totalReceived).toLocaleString()})
                        </span>
                      )}
                    </td>
                    <td className="font-mono text-right">{o.entries}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="lp-mobile-card-list md:hidden">
              {offerSummary.map((o) => (
                <li key={`${o.offerId}-${o.currency}`} className="lp-mobile-card">
                  <div className="lp-mobile-card-header">
                    <span>{o.offerName}</span>
                    <span className="font-mono text-xs muted">{o.currency}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Network</span>
                    <span className="lp-mobile-card-value muted text-xs">{o.network || '—'}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label" title="RECEIVED only — chia tiền Founder dùng cột này">Lãi (đã nhận)</span>
                    <span className="lp-mobile-card-value font-mono">{o.totalReceived.toLocaleString()}</span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label" title="RECEIVED + PENDING + APPROVED — quan sát trạng thái">Lãi (gồm dự kiến)</span>
                    <span className="lp-mobile-card-value font-mono">
                      {o.totalPending.toLocaleString()}
                      {o.totalPending > o.totalReceived && (
                        <span
                          className="ml-1 text-xs muted"
                          title={`+${(o.totalPending - o.totalReceived).toLocaleString()} chưa nhận (PENDING/APPROVED)`}
                        >
                          (+{(o.totalPending - o.totalReceived).toLocaleString()})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Entries</span>
                    <span className="lp-mobile-card-value font-mono">{o.entries}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {/* Recent entries — K3b V4: hai trạng thái tách bạch (đã bán / chưa bán · float) */}
      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-3">Recent entries (100)</h2>

        {/* K4a-REMIND (2026-08-30) · counter chống-im-lặng · N dòng PENDING chưa
            điền expectedAt. Hiện với LEADER+ · STAFF không thấy (server gate ⇒ 0). */}
        {pendingMissingExpectedCount > 0 && (
          <div
            className="mb-3 p-2 rounded text-xs"
            style={{ background: 'var(--status-info-bg)', color: 'var(--status-info-fg)', border: '1px solid var(--status-info-fg)' }}
            title="PENDING mà không có ngày dự kiến ⇒ alert 3-ngày không có căn cứ để bắn. Điền ngày dự kiến ở form nhập tay hoặc mở nhanh dòng để bổ sung."
          >
            <Icon name="warning" size={12} /> <b>{pendingMissingExpectedCount.toLocaleString()}</b> entry PENDING thiếu ngày dự kiến —
            alert nhắc quá hạn 3 ngày sẽ không bắn cho các dòng này (K4a-REMIND · GATE §14 G5)
          </div>
        )}

        {/* K3b V6-f · D-gate người ĐỌC counter unresolved — dòng chưa gán đơn vị hoặc mã lạ. */}
        {unresolvedCount > 0 && (
          <div
            className="mb-3 p-2 rounded text-xs"
            style={{ background: 'var(--status-warn-bg)', color: 'var(--status-warn-fg)', border: '1px solid var(--status-warn-fg)' }}
            title="Dòng có currencyId=NULL (nhập trước K3b hoặc mã đơn vị nằm ngoài bảng Currency). Không quy đổi được, không bán được."
          >
            <Icon name="warning" size={12} /> <b>{unresolvedCount.toLocaleString()}</b> dòng hoa hồng chưa gán đơn vị (currencyId=NULL) —
            không quy đổi được, không bán được (D89 · V6-f)
          </div>
        )}

        {/* K3b V3/V4 · Bulk-sell action bar — chỉ FOUNDER+ thấy. */}
        {canBulkSell && selectedIds.size > 0 && (
          <div
            className="mb-3 p-3 rounded flex items-center gap-2 flex-wrap"
            style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}
          >
            <div className="text-sm font-medium">
              Bán {selectedIds.size} dòng
              {selectedCurrencyCode && (
                <span className="ml-1 font-mono text-xs muted">({selectedCurrencyCode})</span>
              )}
            </div>
            <input
              type="date"
              value={sellSoldAt}
              onChange={(e) => setSellSoldAt(e.target.value)}
              className="lp-input"
              style={{ maxWidth: 150 }}
              placeholder="Ngày bán"
            />
            <input
              type="number"
              step="0.000001"
              value={sellRateVnd}
              onChange={(e) => setSellRateVnd(e.target.value)}
              className="lp-input"
              style={{ maxWidth: 180 }}
              placeholder={`Rate ₫/${selectedCurrencyCode || 'đơn vị'}`}
            />
            <button
              className="lp-btn lp-btn-primary"
              onClick={submitBulkSell}
              disabled={sellBusy || selectedCurrencyMixed || selectedHasNull}
              title={
                selectedCurrencyMixed
                  ? 'E9 · Tick chứa nhiều đơn vị — chỉ bán được cùng một đơn vị/lần'
                  : selectedHasNull
                  ? 'Có dòng chưa gán đơn vị (currencyId=NULL)'
                  : 'Bán các dòng đã tick'
              }
            >
              {sellBusy ? '…' : 'Bán'}
            </button>
            <button
              className="lp-btn"
              onClick={() => setSelectedIds(new Set())}
              disabled={sellBusy}
            >
              Bỏ tick
            </button>
            {(selectedCurrencyMixed || selectedHasNull || sellError) && (
              <div className="text-xs w-full" style={{ color: 'var(--status-bad-fg)' }}>
                {selectedHasNull
                  ? 'Có dòng chưa gán đơn vị — không bán được (nhập lại đơn vị trước · D79)'
                  : selectedCurrencyMixed
                  ? `E9 · Tick chứa ${selectedCurrencyIds.size} đơn vị khác nhau — CHỈ bán được các dòng CÙNG MỘT đơn vị`
                  : sellError}
              </div>
            )}
          </div>
        )}

        {recent.length === 0 ? (
          <div className="muted text-sm">Chưa có commission entry nào.</div>
        ) : (
          <>
          <table className="lp-table hidden md:table">
            <thead>
              <tr>
                {canBulkSell && <th style={{ width: 30 }}></th>}
                {/* L-4 N2 · Earned month = KỲ PHÁT SINH. Date column keeps entryDate for reference. */}
                <th title="Kỳ phát sinh — trục kế toán N2">Kỳ (earnedMonth)</th>
                <th>Date (entry)</th>
                <th>Nhận</th>
                <th>Trạng thái</th>
                <th>Offer</th>
                <th className="text-right">Amount</th>
                <th>Đơn vị</th>
                {/* K3b V4 · 2 trạng thái tách bạch: đã bán ↔ chưa bán. CẤM gộp thành 1 số. */}
                <th title="Ngày bán USD/USDT/… ra VNĐ. NULL = float chưa bán (D32)">Ngày bán</th>
                <th className="text-right" title="Nhãn hệ 'giá bán' (D30a). VNĐ = amount × rate của DÒNG (E9). NULL = float">
                  VNĐ đã bán
                </th>
                <th>CID</th>
                <th>Source</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => {
                const sold = r.soldAt != null && r.saleRateVnd != null;
                // K3b V4 · CẤM quy VNĐ chưa bán; CẤM tỷ giá trung bình — mỗi dòng nhân rate của nó.
                const vndSold = sold ? r.grossAmount * (r.saleRateVnd as number) : null;
                return (
                  <tr key={r.id}>
                    {canBulkSell && (
                      <td>
                        {/* K3b V7a · D91 · dòng đã bán KHÔNG tick được ở luồng thường.
                            Sửa tỷ giá ⇒ nút "Sửa bán" (cột cuối) — cửa RIÊNG, ma sát 2 bước. */}
                        {sold ? (
                          <button
                            type="button"
                            className="lp-btn lp-btn-xs"
                            onClick={() => openEdit(r)}
                            title="Đã bán = khoá (D91). Bấm để mở cửa SỬA riêng — 2 bước, retype tỷ giá, có audit."
                          >
                            Sửa
                          </button>
                        ) : (
                          <input
                            type="checkbox"
                            className="lp-checkbox"
                            checked={selectedIds.has(r.id)}
                            onChange={() => toggleSelect(r.id)}
                            disabled={r.currencyId == null}
                            title={r.currencyId == null ? 'Chưa gán đơn vị — không bán được' : 'Tick để bán'}
                          />
                        )}
                      </td>
                    )}
                    <td className="font-mono">
                      {r.earnedMonth}
                      {r.backfilled && (
                        <span
                          className="ml-1 text-xs muted"
                          title="Suy diễn: tháng trước entryDate (net-30 assumption). Sửa tay nếu sai."
                        >
                          ~
                        </span>
                      )}
                    </td>
                    <td>{r.entryDate}</td>
                    <td className="text-xs muted">
                      {r.receivedAt ? r.receivedAt.slice(0, 10) : '—'}
                    </td>
                    <td>
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded ${
                          r.status === 'RECEIVED' ? 'bg-status-good-bg text-status-good-fg' :
                          r.status === 'PENDING'  ? 'bg-status-warn-bg text-status-warn-fg' :
                          r.status === 'APPROVED' ? 'bg-status-info-bg text-status-info-fg' :
                          r.status === 'DECLINED' ? 'bg-status-bad-bg text-status-bad-fg' :
                          'muted'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="font-medium">{r.offerName}</td>
                    <td className="font-mono text-right">{r.grossAmount.toLocaleString()}</td>
                    <td className="font-mono">
                      {r.currencyCode ?? r.currency}
                      {r.currencyId == null && (
                        <span className="ml-1 inline-flex align-middle" style={{ color: 'var(--status-warn-fg)' }} title="currencyId=NULL — chưa gán trong bảng Currency"><Icon name="warning" size={11} /></span>
                      )}
                    </td>
                    <td className="text-xs">
                      {sold ? (
                        (r.soldAt as string).slice(0, 10)
                      ) : (
                        <span className="text-xs muted" title="Chưa bán — float của chuỗi ký quỹ (§3.2)">float</span>
                      )}
                    </td>
                    <td className="font-mono text-right">
                      {sold && vndSold != null ? (
                        <span title={`giá bán (D30a) · rate ${(r.saleRateVnd as number).toLocaleString()} ₫/${r.currencyCode ?? r.currency}`}>
                          {Math.round(vndSold).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-xs muted" title="Chưa bán · CẤM quy VNĐ (D84 H1)">—</span>
                      )}
                    </td>
                    <td className="font-mono text-xs">{r.matchedCid || '—'}</td>
                    <td className="text-xs muted">{r.importSource}</td>
                    <td className="text-xs muted">{r.notes || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul className="lp-mobile-card-list md:hidden">
            {recent.map((r) => {
              const sold = r.soldAt != null && r.saleRateVnd != null;
              const vndSold = sold ? r.grossAmount * (r.saleRateVnd as number) : null;
              const statusCls = r.status === 'RECEIVED' ? 'bg-status-good-bg text-status-good-fg'
                : r.status === 'PENDING'  ? 'bg-status-warn-bg text-status-warn-fg'
                : r.status === 'APPROVED' ? 'bg-status-info-bg text-status-info-fg'
                : r.status === 'DECLINED' ? 'bg-status-bad-bg text-status-bad-fg'
                : 'muted';
              return (
                <li key={r.id} className="lp-mobile-card">
                  <div className="lp-mobile-card-header">
                    <span className="font-mono">
                      {r.earnedMonth}
                      {r.backfilled && (
                        <span className="ml-1 text-xs muted" title="Suy diễn: tháng trước entryDate (net-30 assumption). Sửa tay nếu sai.">~</span>
                      )}
                    </span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${statusCls}`}>{r.status}</span>
                  </div>
                  <div className="font-medium">{r.offerName}</div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Amount</span>
                    <span className="lp-mobile-card-value font-mono">
                      {r.grossAmount.toLocaleString()} <span className="text-xs muted">{r.currencyCode ?? r.currency}</span>
                      {r.currencyId == null && (
                        <span className="ml-1 inline-flex align-middle" style={{ color: 'var(--status-warn-fg)' }} title="currencyId=NULL — chưa gán trong bảng Currency"><Icon name="warning" size={11} /></span>
                      )}
                    </span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Date · Received</span>
                    <span className="lp-mobile-card-value text-xs">{r.entryDate} · <span className="muted">{r.receivedAt ? r.receivedAt.slice(0, 10) : '—'}</span></span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">Sold · VNĐ</span>
                    <span className="lp-mobile-card-value font-mono text-xs">
                      {sold ? (
                        <>
                          {(r.soldAt as string).slice(0, 10)} · <span title={`giá bán (D30a) · rate ${(r.saleRateVnd as number).toLocaleString()} ₫/${r.currencyCode ?? r.currency}`}>
                            {vndSold != null ? Math.round(vndSold).toLocaleString() : '—'} ₫
                          </span>
                        </>
                      ) : (
                        <span className="muted" title="Chưa bán — float của chuỗi ký quỹ (§3.2)">float · CẤM quy VNĐ (D84 H1)</span>
                      )}
                    </span>
                  </div>
                  <div className="lp-mobile-card-row">
                    <span className="lp-mobile-card-label">CID · Source</span>
                    <span className="lp-mobile-card-value font-mono text-xs">{r.matchedCid || '—'} · <span className="muted">{r.importSource}</span></span>
                  </div>
                  {r.notes ? (
                    <div className="lp-mobile-card-row lp-mobile-card-row--stack">
                      <span className="lp-mobile-card-label">Notes</span>
                      <span className="text-xs muted">{r.notes}</span>
                    </div>
                  ) : null}
                  {canBulkSell && (
                    <div className="lp-mobile-card-footer">
                      {sold ? (
                        <button
                          type="button"
                          className="lp-btn lp-btn-xs"
                          onClick={() => openEdit(r)}
                          title="Đã bán = khoá (D91). Bấm để mở cửa SỬA riêng — 2 bước, retype tỷ giá, có audit."
                        >
                          Sửa
                        </button>
                      ) : (
                        <label className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            className="lp-checkbox"
                            checked={selectedIds.has(r.id)}
                            onChange={() => toggleSelect(r.id)}
                            disabled={r.currencyId == null}
                            title={r.currencyId == null ? 'Chưa gán đơn vị — không bán được' : 'Tick để bán'}
                          />
                          <span className="muted">Tick để bán</span>
                        </label>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          </>
        )}
      </div>

      {/* K3b V7c · D91 · Modal SỬA BÁN 2 bước — ma sát cao, retype tỷ giá mới, không OK-lần-hai.
          Modal CHỈ mở qua openEdit() được gọi từ dòng `sold` (soldAt+saleRateVnd non-null),
          nên trích `oldRate` non-null ở top; không dùng `?? 0` để phá pattern guard (d1). */}
      {editRow && editRow.saleRateVnd != null && editRow.soldAt != null && (() => {
        const oldRate = Number(editRow.saleRateVnd);
        const oldVnd  = editRow.grossAmount * oldRate;
        const newRateNum = Number(editRate);
        const newVndPreview = Number.isFinite(newRateNum) && newRateNum > 0 ? editRow.grossAmount * newRateNum : null;
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.5)' }}
          onClick={closeEdit}
        >
          <div
            className="card p-5 w-full mx-4"
            style={{ maxWidth: 560, background: 'var(--surface)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 mb-3">
              <Icon name="warning" size={14} />
              <h3 className="text-lg font-semibold">Sửa tỷ giá bán · {editRow.offerName}</h3>
            </div>
            <div className="text-xs muted mb-4">
              <b>Đã bán = khoá (D91)</b>. Sửa được, nhưng có dấu vết vĩnh viễn (audit).
              Bấm nhầm không được phép dẫn tới sửa số tiền đã chốt.
            </div>

            {editStep === 1 ? (
              <>
                <div className="p-3 mb-3 rounded text-sm" style={{ background: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                  <div className="mb-1"><b>Đơn vị:</b> <span className="font-mono">{editRow.currencyCode ?? editRow.currency}</span></div>
                  <div className="mb-1"><b>Lượng:</b> <span className="font-mono">{editRow.grossAmount.toLocaleString()}</span></div>
                  <div className="mb-1"><b>Tỷ giá cũ:</b> <span className="font-mono">{oldRate.toLocaleString()}</span> ₫/{editRow.currencyCode ?? editRow.currency}</div>
                  <div className="mb-1"><b>VNĐ đã bán CŨ:</b> <span className="font-mono">{Math.round(oldVnd).toLocaleString()}</span> ₫</div>
                  <div><b>Ngày bán cũ:</b> {(editRow.soldAt || '').slice(0, 10)}</div>
                </div>
                <div className="mb-3">
                  <label className="text-xs muted block mb-1">Ngày bán MỚI</label>
                  <input
                    type="date"
                    value={editSoldAt}
                    onChange={(e) => setEditSoldAt(e.target.value)}
                    className="lp-input w-full"
                  />
                </div>
                <div className="mb-3">
                  <label className="text-xs muted block mb-1">Tỷ giá bán MỚI (₫/{editRow.currencyCode ?? editRow.currency})</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={editRate}
                    onChange={(e) => setEditRate(e.target.value)}
                    className="lp-input w-full"
                  />
                </div>
                <div className="p-3 mb-3 rounded text-sm" style={{ background: 'var(--status-warn-bg)', color: 'var(--status-warn-fg)' }}>
                  <div className="mb-1"><b>VNĐ đã bán MỚI (dự kiến):</b> <span className="font-mono">{
                    newVndPreview != null ? Math.round(newVndPreview).toLocaleString() : '—'
                  }</span> ₫</div>
                  <div className="text-xs">Δ = {
                    newVndPreview != null
                      ? Math.round(newVndPreview - oldVnd).toLocaleString()
                      : '—'
                  } ₫</div>
                </div>
                <div className="flex justify-end gap-2">
                  <button className="lp-btn" onClick={closeEdit}>Huỷ</button>
                  <button
                    className="lp-btn lp-btn-primary"
                    onClick={() => {
                      const rate = Number(editRate);
                      if (!/^\d{4}-\d{2}-\d{2}$/.test(editSoldAt)) { setEditError('Ngày bán YYYY-MM-DD'); return; }
                      if (!Number.isFinite(rate) || rate <= 0) { setEditError('Tỷ giá mới phải > 0'); return; }
                      setEditError(null);
                      setEditConfirmRate('');
                      setEditStep(2);
                    }}
                  >
                    Tiếp → xác nhận
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="p-3 mb-3 rounded text-sm" style={{ background: 'var(--status-bad-bg)', color: 'var(--status-bad-fg)' }}>
                  <div className="mb-2"><b>Xác nhận (V7c · gõ LẠI đúng tỷ giá mới)</b></div>
                  <div className="mb-1">Bạn sắp ghi đè bản ghi <b>đã bán</b>. Hành động này ghi vào audit vĩnh viễn.</div>
                  <div className="mb-1"><b>Tỷ giá:</b> {oldRate.toLocaleString()} → <b>{Number(editRate).toLocaleString()}</b> ₫/{editRow.currencyCode ?? editRow.currency}</div>
                  <div><b>VNĐ:</b> {Math.round(oldVnd).toLocaleString()} → <b>{Math.round(editRow.grossAmount * Number(editRate)).toLocaleString()}</b> ₫</div>
                </div>
                <div className="mb-3">
                  <label className="text-xs muted block mb-1">Gõ LẠI tỷ giá mới ({Number(editRate).toLocaleString()}) để xác nhận</label>
                  <input
                    type="number"
                    step="0.000001"
                    value={editConfirmRate}
                    onChange={(e) => setEditConfirmRate(e.target.value)}
                    className="lp-input w-full"
                    placeholder={`Gõ đúng ${editRate}`}
                    autoFocus
                  />
                </div>
                {editError && (
                  <div className="text-xs mb-2" style={{ color: 'var(--status-bad-fg)' }}>{editError}</div>
                )}
                <div className="flex justify-end gap-2">
                  <button className="lp-btn" onClick={() => setEditStep(1)} disabled={editBusy}>← Quay lại</button>
                  <button
                    className="lp-btn lp-btn-primary"
                    onClick={submitEdit}
                    disabled={editBusy || Number(editConfirmRate) !== Number(editRate)}
                    title={Number(editConfirmRate) !== Number(editRate) ? 'Phải gõ đúng tỷ giá mới' : 'Ghi vào audit'}
                  >
                    {editBusy ? '…' : 'Ghi đè · lưu audit'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        );
      })()}
    </div>
  );
}
