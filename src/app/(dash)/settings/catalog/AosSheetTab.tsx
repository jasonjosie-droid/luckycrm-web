'use client';

// K7c-α · V4 tối thiểu · D102 · D107 · D108 · D131c
//
// Tab thứ 5 của /settings/catalog — "AOS Sheet" (bản COPY per-workspace).
// SCOPE α:
//   ① dán link Google Sheet
//   ② xem trước (LKCRM đọc và HIỆN RA cái nó thấy · D131c)
//   ③ xác nhận tường minh "đây là bản COPY, cho LKCRM ghi vào"
//   ④ đóng dấu vân tay + lưu sheetId
//   ⑤ bấm "Sync Funds" ⇒ writer chạy · trả report "đã ghi gì"
//
// KHÔNG cook ở α (để γ): wizard 3-step template + link + copy nút email · dải
// cảnh báo ĐỎ khi đổi link (V4b). Ở α: tab hiển thị Sheet ID hiện tại + nút
// "Đổi link" mở lại luồng ①-④, KHÔNG có banner đỏ (D128c ⇒ γ).

import { useState } from 'react';

type FingerprintStatus = 'match' | 'mismatch' | 'not-stamped';

type PreviewResult = {
  ok: true;
  sheetId: string;
  title: string;
  sheetTitles: string[];
  fingerprint: { status: FingerprintStatus; workspaceId?: number };
  projectOsSignal: { hasSignal: boolean; sample: string | null };
  fundsHeader:
    | { ok: true; headerRow: number }
    | { ok: false; error: string; missing: string[]; found: string[] };
  currentSheetId: string | null;
};

type ApiError = { ok: false; error: string; message?: string };

type WriteReport = {
  sheet: string;
  rowsInserted: number;
  rowsUpdated: number;
  cellsWritten: number;
  warnings: string[];
  notes: string[];
};

type Props = {
  currentSheetId: string | null;
  workspaceName: string | null;
};

const TEMPLATE_ID = '1KDHLuJF3gu3H_d8YDq59gCYNppnFQE6P1oBUFHMiHl0';
const ROBOT_EMAIL = 'googlesheet@luckycrm-net.iam.gserviceaccount.com';

export default function AosSheetTab({ currentSheetId, workspaceName }: Props) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<'preview' | 'confirm' | 'sync' | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{ sheetId: string } | null>(null);
  const [syncReport, setSyncReport] = useState<WriteReport | null>(null);

  async function callApi<T>(path: string, body: unknown): Promise<T | ApiError> {
    const r = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return r.json();
  }

  async function onPreview() {
    setBusy('preview');
    setError(null);
    setPreview(null);
    setConfirmed(null);
    setSyncReport(null);
    const res = await callApi<PreviewResult>('/api/aos-sheet/preview', { url });
    setBusy(null);
    if ('ok' in res && res.ok) {
      setPreview(res);
    } else {
      setError((res as ApiError).message ?? (res as ApiError).error ?? 'preview-failed');
    }
  }

  async function onConfirm() {
    if (!preview) return;
    setBusy('confirm');
    setError(null);
    const res = await callApi<{ ok: true; sheetId: string }>('/api/aos-sheet/confirm', {
      url,
      confirmed: true,
    });
    setBusy(null);
    if ('ok' in res && res.ok) {
      setConfirmed({ sheetId: (res as { sheetId: string }).sheetId });
    } else {
      setError((res as ApiError).message ?? (res as ApiError).error ?? 'confirm-failed');
    }
  }

  async function onSync() {
    setBusy('sync');
    setError(null);
    setSyncReport(null);
    const res = await callApi<{ ok: true; report: WriteReport }>('/api/aos-sheet/sync-funds', {});
    setBusy(null);
    if ('ok' in res && res.ok) {
      setSyncReport((res as { report: WriteReport }).report);
    } else {
      setError((res as ApiError).message ?? (res as ApiError).error ?? 'sync-failed');
    }
  }

  const isLinkedNow = currentSheetId != null || confirmed != null;
  const canConfirm =
    preview &&
    preview.fingerprint.status !== 'mismatch' &&
    (preview.fundsHeader.ok || false) &&
    !preview.projectOsSignal.hasSignal;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">AOS Sheet · Bản COPY của nhóm {workspaceName ? `"${workspaceName}"` : ''}</h2>
        <p className="text-sm text-secondary mt-1">
          LKCRM ghi số vào một <b>bản COPY</b> của Google Sheet mẫu để đối chiếu độ chính xác (D131). Sheet AOS thật vẫn do ProjectOS ghi — LKCRM tuyệt đối không đụng.
        </p>
      </div>

      <div className="rounded-lg border border-decorative bg-surface-panel p-4 space-y-3">
        <div className="text-sm font-semibold">Ba bước chuẩn bị bản COPY</div>
        <ol className="text-sm space-y-2 list-decimal ml-5">
          <li>
            Mở{' '}
            <a
              href={`https://docs.google.com/spreadsheets/d/${TEMPLATE_ID}/copy`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              template AffiliateOS
            </a>{' '}
            → bấm <b>Make a Copy</b> về Drive của bạn.
          </li>
          <li>
            Mở bản copy → <b>Share</b> → thêm email robot với quyền <b>Editor</b>:
            <div className="mt-1 flex items-center gap-2">
              <code className="rounded bg-surface-sunken px-2 py-1 text-xs">{ROBOT_EMAIL}</code>
              <button
                type="button"
                className="text-xs text-primary underline"
                onClick={() => navigator.clipboard.writeText(ROBOT_EMAIL)}
              >
                Chép
              </button>
            </div>
          </li>
          <li>Dán link của bản copy vào ô dưới → bấm <b>Xem trước</b>.</li>
        </ol>
      </div>

      {isLinkedNow && !confirmed && (
        <div className="rounded-lg border border-decorative bg-surface-panel p-3 text-sm">
          <div className="font-medium">Sheet hiện tại của workspace:</div>
          <code className="text-xs">{currentSheetId}</code>
          <div className="mt-1 text-secondary text-xs">
            Dán link mới ở dưới và bấm Xem trước để đổi (dải cảnh báo ĐỎ đổi link sẽ có ở γ).
          </div>
        </div>
      )}

      <div className="space-y-2">
        <label className="text-sm font-medium">Link Google Sheet của bản COPY</label>
        <div className="flex gap-2">
          <input
            type="text"
            className="flex-1 rounded-md border border-decorative bg-white px-3 py-2 text-sm"
            placeholder="https://docs.google.com/spreadsheets/d/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button
            type="button"
            onClick={onPreview}
            disabled={!url.trim() || busy != null}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy === 'preview' ? 'Đang đọc...' : 'Xem trước'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-status-bad-line bg-status-bad-bg p-3 text-sm text-status-bad-fg">
          {error}
        </div>
      )}

      {preview && (
        <div className="rounded-lg border border-decorative bg-surface-panel p-4 space-y-3">
          <div className="text-sm font-semibold">LKCRM đọc được gì từ file này:</div>

          <div className="text-sm">
            <b>Tên file:</b> {preview.title || '(không rõ)'}
          </div>
          <div className="text-sm">
            <b>Các sheet:</b> {preview.sheetTitles.join(' · ')}
          </div>

          <div className="text-sm">
            <b>Kiểm header sheet Funds:</b>{' '}
            {preview.fundsHeader.ok ? (
              <span className="text-status-good-fg">OK (R{preview.fundsHeader.headerRow})</span>
            ) : (
              <span className="text-data-neg">
                LỆCH — {preview.fundsHeader.error}
              </span>
            )}
          </div>

          <div className="text-sm">
            <b>Dấu vân tay:</b>{' '}
            {preview.fingerprint.status === 'match' && (
              <span className="text-status-good-fg">
                khớp workspace hiện tại (đã đóng dấu trước đó)
              </span>
            )}
            {preview.fingerprint.status === 'not-stamped' && (
              <span>chưa có — sẽ được đóng dấu khi Founder xác nhận</span>
            )}
            {preview.fingerprint.status === 'mismatch' && (
              <span className="text-data-neg font-semibold">
                CẢNH BÁO: file đã đóng dấu workspace khác ({preview.fingerprint.workspaceId}) — KHÔNG THỂ dùng
              </span>
            )}
          </div>

          {preview.projectOsSignal.hasSignal && (
            <div className="rounded-md border border-status-bad-line bg-status-bad-bg p-3 text-sm text-status-bad-fg">
              <b>CẢNH BÁO MẠNH:</b> file này có dấu hiệu ProjectOS đang dùng (NOTE JSON <code>projectOS:true</code>). Ghi thêm từ LKCRM sẽ TRANH CHẤP với ProjectOS. Chỉ tiếp tục nếu bạn chắc chắn đây là <b>BẢN COPY</b>, không phải AOS thật.
              <div className="mt-2 text-xs opacity-75">Mẫu note: <code>{preview.projectOsSignal.sample}</code></div>
            </div>
          )}

          <div className="pt-2 border-t border-decorative">
            <button
              type="button"
              onClick={onConfirm}
              disabled={!canConfirm || busy != null}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy === 'confirm'
                ? 'Đang đóng dấu...'
                : 'Xác nhận: đây là bản COPY, cho LKCRM ghi vào'}
            </button>
            {!canConfirm && !preview.fundsHeader.ok && (
              <div className="mt-2 text-xs text-data-neg">
                Header không khớp ⇒ không thể ghi. Kiểm tra sheet Funds có đúng cột A-K không.
              </div>
            )}
            {!canConfirm && preview.projectOsSignal.hasSignal && (
              <div className="mt-2 text-xs text-data-neg">
                Có dấu hiệu ProjectOS ⇒ mặc định KHÔNG cho bật (D131c) — nếu vẫn chắc chắn, hỏi Master.
              </div>
            )}
          </div>
        </div>
      )}

      {confirmed && (
        <div className="rounded-lg border border-status-good-line bg-status-good-bg p-4 space-y-3">
          <div className="text-sm font-semibold text-status-good-fg">
            Đã đóng dấu vân tay và lưu Sheet ID: <code>{confirmed.sheetId}</code>
          </div>

          <div>
            <button
              type="button"
              onClick={onSync}
              disabled={busy != null}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy === 'sync' ? 'Đang ghi...' : 'Sync Funds ngay'}
            </button>
          </div>
        </div>
      )}

      {syncReport && (
        <div className="rounded-lg border border-decorative bg-surface-panel p-4 space-y-2">
          <div className="text-sm font-semibold">Kết quả sync {syncReport.sheet}</div>
          <div className="text-sm">
            Đã thêm <b>{syncReport.rowsInserted}</b> dòng · ghi <b>{syncReport.cellsWritten}</b> ô
          </div>
          {syncReport.notes.length > 0 && (
            <ul className="text-xs text-secondary space-y-1 list-disc ml-5">
              {syncReport.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          {syncReport.warnings.length > 0 && (
            <div className="rounded bg-status-bad-bg p-2 text-xs text-status-bad-fg space-y-1">
              {syncReport.warnings.map((w, i) => (
                <div key={i}>! {w}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
