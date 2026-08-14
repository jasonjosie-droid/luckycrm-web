'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import CommissionEntryForm from '@/components/commission/CommissionEntryForm';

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
              <div className="text-sm" style={{ color: '#c33' }}>Error: {preview.error || 'unknown'}</div>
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
