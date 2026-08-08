'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';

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

// L-4 v9 (2026-08-05) · Compute default earnedMonth for the manual-entry form.
// Defaults to previous month relative to today VN — matches net-30 assumption.
// User can override via the month picker.
function defaultEarnedMonthNow(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1; // 1..12
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return `${py}-${String(pm).padStart(2, '0')}`;
}

export default function CommissionClient({
  recent,
  offerSummary,
  // L-4 MED-1 · true for LEADER/FOUNDER/SYSTEM. false → hide manual entry form
  // (backend already 403s at /api/commission/manual; this just cleans the UX).
  canManualEntry,
}: {
  recent: Recent[];
  offerSummary: OfferSummary[];
  canManualEntry: boolean;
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

  // L-4 v9 (2026-08-05) · Manual-entry form state. Used for one-off commission
  // rows that don't fit XLSX pipeline (net-7 partner, correction, testing).
  // earnedMonth defaults to priorMonthOf(receivedAt) but is user-editable —
  // this is Jason's "chỗ xử lý đối tác net-7 mà không cần đụng code".
  const [entryReceivedAt, setEntryReceivedAt] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [entryEarnedMonth, setEntryEarnedMonth] = useState<string>(() => defaultEarnedMonthNow());
  const [entryStatus, setEntryStatus] = useState<'RECEIVED' | 'PENDING' | 'APPROVED' | 'DECLINED'>('RECEIVED');
  const [entryOfferName, setEntryOfferName] = useState('');
  const [entryNetwork, setEntryNetwork] = useState('');
  const [entryAmount, setEntryAmount] = useState<string>('');
  const [entryCurrency, setEntryCurrency] = useState<string>('USD');
  const [entryMatchedCid, setEntryMatchedCid] = useState<string>('');
  const [entryNotes, setEntryNotes] = useState<string>('');
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryResult, setEntryResult] = useState<{ ok: boolean; error?: string; entryId?: number } | null>(null);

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
          network: entryNetwork.trim() || null,
          grossAmount: gross,
          currency: entryCurrency.trim().toUpperCase() || 'USD',
          matchedCid: entryMatchedCid.trim() || null,
          notes: entryNotes.trim() || null,
          earnedMonth: entryEarnedMonth,
          receivedAt: entryReceivedAt,
          status: entryStatus,
        }),
      });
      const data = await res.json();
      setEntryResult(data);
      if (data.ok) {
        setEntryOfferName('');
        setEntryAmount('');
        setEntryMatchedCid('');
        setEntryNotes('');
        setTimeout(() => router.refresh(), 500);
      }
    } catch (err) {
      setEntryResult({ ok: false, error: String((err as Error).message) });
    } finally {
      setEntryBusy(false);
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
          <div className="mt-4 p-3 rounded" style={{ background: 'var(--bg-alt, var(--surface-raised))', border: '1px solid var(--border, #ddd)' }}>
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
                    ✓ Imported <b>{preview.imported}</b> · Skipped {preview.skipped} · Total rows {preview.totalRows}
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
              <div className="text-sm" style={{ color: '#c33' }}>Error: {preview.error || 'unknown'}</div>
            )}
          </div>
        )}
      </div>

      {/* L-4 v9 (2026-08-05) · Manual commission entry form.
          3 date-related inputs match N2/N4:
            - Kỳ (earnedMonth): month picker, defaults priorMonthOf(receivedAt).
              User MUST override for net-7 partners (Jason chốt: "chỗ xử lý
              không cần đụng code").
            - Nhận (receivedAt): calendar picker, defaults today.
            - Trạng thái: dropdown PENDING | APPROVED | DECLINED | RECEIVED.
          MED-1 (2026-08-05) · LEADER+ only. Server 403s otherwise; hide UI too. */}
      {canManualEntry && (
      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-3">Nhập tay 1 dòng commission</h2>
        <div className="text-xs muted mb-3">
          Dùng khi XLSX chưa có dòng đó, hoặc cần chỉnh 1 dòng lẻ (đối tác net-7,
          truy thu kỳ cũ, correction). Nhập tay = <code>importSource: MANUAL</code>.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="text-xs">
            Offer name *
            <input className="lp-input w-full mt-1" value={entryOfferName}
              onChange={(e) => setEntryOfferName(e.target.value)}
              placeholder="VD: Booking.com Nov 2026" />
          </label>
          <label className="text-xs">
            Network
            <input className="lp-input w-full mt-1" value={entryNetwork}
              onChange={(e) => setEntryNetwork(e.target.value)}
              placeholder="VD: Awin / CJ" />
          </label>
          <label className="text-xs">
            Gross amount *
            <input className="lp-input w-full mt-1 font-mono" value={entryAmount}
              onChange={(e) => setEntryAmount(e.target.value)}
              inputMode="decimal" placeholder="1500.00" />
          </label>
          <label className="text-xs">
            Currency
            <input className="lp-input w-full mt-1 font-mono" value={entryCurrency}
              onChange={(e) => setEntryCurrency(e.target.value)}
              maxLength={3} />
          </label>
          <label className="text-xs" title="Kỳ phát sinh — trục kế toán N2. Mặc định = tháng trước ngày nhận. Đổi tay cho đối tác net-7.">
            Kỳ (earnedMonth) *
            <input className="lp-input w-full mt-1 font-mono" type="month"
              value={entryEarnedMonth}
              onChange={(e) => setEntryEarnedMonth(e.target.value)} />
          </label>
          <label className="text-xs" title="Ngày thực nhận tiền (payout date từ đối tác).">
            Ngày nhận (receivedAt)
            <input className="lp-input w-full mt-1 font-mono" type="date"
              value={entryReceivedAt}
              onChange={(e) => {
                setEntryReceivedAt(e.target.value);
                // Auto-update earnedMonth to priorMonth of new receivedAt (net-30 default).
                // User override sticks — this only fires when receivedAt changes.
                const m = /^(\d{4})-(\d{2})/.exec(e.target.value);
                if (m) {
                  const y = Number(m[1]);
                  const mo = Number(m[2]);
                  const py = mo === 1 ? y - 1 : y;
                  const pm = mo === 1 ? 12 : mo - 1;
                  setEntryEarnedMonth(`${py}-${String(pm).padStart(2, '0')}`);
                }
              }} />
          </label>
          <label className="text-xs" title="RECEIVED = chia tiền dùng cột này. PENDING/APPROVED = dự kiến. DECLINED = loại.">
            Trạng thái *
            <select className="lp-input w-full mt-1 font-mono" value={entryStatus}
              onChange={(e) => setEntryStatus(e.target.value as typeof entryStatus)}>
              <option value="RECEIVED">RECEIVED (đã nhận)</option>
              <option value="PENDING">PENDING (chờ duyệt)</option>
              <option value="APPROVED">APPROVED (đã duyệt, chờ trả)</option>
              <option value="DECLINED">DECLINED (bị từ chối)</option>
            </select>
          </label>
          <label className="text-xs">
            Matched CID
            <input className="lp-input w-full mt-1 font-mono" value={entryMatchedCid}
              onChange={(e) => setEntryMatchedCid(e.target.value)}
              placeholder="123-456-7890" />
          </label>
          <label className="text-xs col-span-full md:col-span-4">
            Notes
            <input className="lp-input w-full mt-1" value={entryNotes}
              onChange={(e) => setEntryNotes(e.target.value)}
              placeholder="ghi chú tự do" />
          </label>
        </div>
        <div className="flex items-center gap-3 mt-3">
          <button className="lp-btn lp-btn-primary" onClick={submitManualEntry}
            disabled={entryBusy || !entryOfferName || !entryAmount}>
            {entryBusy ? 'Đang lưu…' : 'Thêm dòng'}
          </button>
          {entryResult && (
            entryResult.ok
              ? <span className="text-sm text-data-pos">✓ Đã lưu (id={entryResult.entryId})</span>
              : <span className="text-sm" style={{ color: '#c33' }}>Lỗi: {entryResult.error}</span>
          )}
        </div>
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
          <div className="mt-4 p-3 rounded" style={{ background: 'var(--bg-alt, var(--surface-raised))', border: '1px solid var(--border, #ddd)' }}>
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
                    ✓ Imported <b>{sheetResult.imported}</b> · Skipped {sheetResult.skipped} · Parsed {sheetResult.parsedRows}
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
              <div className="text-sm" style={{ color: '#c33' }}>Error: {sheetResult.error || 'unknown'}</div>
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
          <table className="lp-table">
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
        )}
      </div>

      {/* Recent entries */}
      <div className="card p-4">
        <h2 className="text-lg font-semibold mb-3">Recent entries (100)</h2>
        {recent.length === 0 ? (
          <div className="muted text-sm">Chưa có commission entry nào.</div>
        ) : (
          <table className="lp-table">
            <thead>
              <tr>
                {/* L-4 N2 · Earned month = KỲ PHÁT SINH. Date column keeps entryDate for reference. */}
                <th title="Kỳ phát sinh — trục kế toán N2">Kỳ (earnedMonth)</th>
                <th>Date (entry)</th>
                <th>Nhận</th>
                <th>Trạng thái</th>
                <th>Offer</th>
                <th className="text-right">Amount</th>
                <th>Currency</th>
                <th>CID</th>
                <th>Source</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id}>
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
                  <td className="font-mono">{r.currency}</td>
                  <td className="font-mono text-xs">{r.matchedCid || '—'}</td>
                  <td className="text-xs muted">{r.importSource}</td>
                  <td className="text-xs muted">{r.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
