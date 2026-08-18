'use client';

// K7c-α · V4 · D102 · D107 · D108 · D131c
// K7c-γ · V1/V2/V3/V4 · D128c · D129c · D131b · D131c · D133b
// K7c-γ-FIX-2 · D148 · vỏ mỏng, MỌI đường API đi qua @/lib/aos-sheet/client
//
// Tab thứ 5 của /settings/catalog — "AOS Sheet" (bản COPY per-workspace).
// γ THAY THẾ mọi chú thích "để γ" của α — α ĐÃ ship wizard 3-step + link
// template + email robot + nút Chép + dán link (dòng 130-160). γ đóng nốt:
//   ① MỘT CỬA SYNC — nút render TỪ BẢNG khai `SYNC_TARGET_META`, không gõ
//      tay N nút (§0.1e luật 2). Sheet nào header lệch ⇒ nút mờ + nói lý
//      do NGAY (E14 — hành động phản ánh trạng thái thật).
//   ② DẢI ĐỎ ĐỔI LINK — cờ SỐNG trong DB (`Workspace.sheetLinkChangedAt` +
//      `sheetLinkAlertDismissedAt`). CẤM useState/sessionStorage/localStorage/
//      timer cho cờ này (D128c: "bấm X mới tắt" ⇒ phải sống qua tải lại
//      trang · chỉ DB đáp ứng). Nút X gọi hàm `dismissLinkAlert` của client.ts.
//   ③ PREVIEW 4/4 — kiểm header cho MỌI entry `SHEET_CONTRACTS`, render
//      TỪNG DÒNG per sheet, chặn nút CHỈ của sheet lỗi (D129c · E14).
//   ④ WIZARD 3 BƯỚC giữ NGUYÊN (α đã ship) — γ CẤM cook lại.
//
// FIX-2 (D148 · nghĩa 2 "dễ điều chuyển"): file này KHÔNG chép đường dẫn
// miền `aos-sheet` — mọi endpoint qua 4 hàm hành động của `client.ts`.
// Consumer tương lai (`/affiliate-offers/{id}` v.v.) `import { syncTarget }
// from '@/lib/aos-sheet/client'` là dùng được ngay, 0 chép JSX, 0 import
// chéo route.

import { useState } from 'react';
import type { SyncTargetMeta } from '@/lib/aos-sheet/sync-targets';
import {
  previewSheet,
  confirmSheet,
  dismissLinkAlert,
  syncTarget,
  type PreviewResult,
  type WriteReport,
  type HeaderCheckResult,
} from '@/lib/aos-sheet/client';

type Props = {
  currentSheetId: string | null;
  workspaceName: string | null;
  sheetLinkChangedAt: string | null;
  sheetLinkAlertDismissedAt: string | null;
  syncTargets: readonly SyncTargetMeta[];
};

const TEMPLATE_ID = '1KDHLuJF3gu3H_d8YDq59gCYNppnFQE6P1oBUFHMiHl0';
const ROBOT_EMAIL = 'googlesheet@luckycrm-net.iam.gserviceaccount.com';

// D128c · điều kiện HIỆN DẢI ĐỎ: changedAt != null AND
// (dismissedAt == null OR dismissedAt < changedAt).
// !! Cờ ở DB — thuộc tính đọc từ prop (server component đã fetch), KHÔNG
// tính lại ở client. Tải lại trang = server đọc lại DB = cờ đúng.
function shouldShowLinkAlert(
  changedAt: string | null,
  dismissedAt: string | null,
): boolean {
  if (!changedAt) return false;
  if (!dismissedAt) return true;
  return new Date(dismissedAt).getTime() < new Date(changedAt).getTime();
}

export default function AosSheetTab({
  currentSheetId,
  workspaceName,
  sheetLinkChangedAt: initialChangedAt,
  sheetLinkAlertDismissedAt: initialDismissedAt,
  syncTargets,
}: Props) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<'preview' | 'confirm' | 'sync' | 'dismiss' | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{ sheetId: string } | null>(null);
  const [syncReports, setSyncReports] = useState<Record<string, WriteReport>>({});
  // !! D128c: cờ dải đỏ SỐNG ở DB. Sau các thao tác thay đổi cờ (X, hoặc
  // confirm đổi link) ta refetch từ server không đơn giản ở client-only;
  // thay vào đó lưu bản chụp ban đầu + cập nhật ĐỊA PHƯƠNG khi biết chắc.
  // Tải lại trang sẽ đọc lại server ⇒ chân lý ở DB.
  const [changedAt, setChangedAt] = useState<string | null>(initialChangedAt);
  const [dismissedAt, setDismissedAt] = useState<string | null>(initialDismissedAt);

  const showLinkAlert = shouldShowLinkAlert(changedAt, dismissedAt);

  function pickErrorMessage(res: { error: string; message?: string }, fallback: string): string {
    return res.message ?? res.error ?? fallback;
  }

  async function onPreview() {
    setBusy('preview');
    setError(null);
    setPreview(null);
    setConfirmed(null);
    setSyncReports({});
    const res = await previewSheet(url);
    setBusy(null);
    if (res.ok) {
      setPreview(res);
    } else {
      setError(pickErrorMessage(res, 'preview-failed'));
    }
  }

  async function onConfirm() {
    if (!preview) return;
    setBusy('confirm');
    setError(null);
    const res = await confirmSheet(url);
    setBusy(null);
    if (res.ok) {
      setConfirmed({ sheetId: res.sheetId });
      // Nếu đây LÀ đổi link ⇒ server đã ghi sheetLinkChangedAt=now +
      // reset dismissedAt. Cập nhật cờ địa phương ĐỒNG NHẤT với DB.
      if (res.linkChanged) {
        setChangedAt(new Date().toISOString());
        setDismissedAt(null);
      }
    } else {
      setError(pickErrorMessage(res, 'confirm-failed'));
    }
  }

  async function onDismissAlert() {
    setBusy('dismiss');
    const res = await dismissLinkAlert();
    setBusy(null);
    if (res.ok) {
      setDismissedAt(new Date().toISOString());
    } else {
      setError(pickErrorMessage(res, 'dismiss-failed'));
    }
  }

  async function onSync(targetKey: string) {
    setBusy('sync');
    setError(null);
    const res = await syncTarget(targetKey);
    setBusy(null);
    if (res.ok) {
      setSyncReports((prev) => ({ ...prev, [targetKey]: res.report }));
    } else {
      setError(pickErrorMessage(res, 'sync-failed'));
    }
  }

  const isLinkedNow = currentSheetId != null || confirmed != null;
  const canConfirm =
    preview != null &&
    preview.fingerprint.status !== 'mismatch' &&
    !preview.projectOsSignal.hasSignal;

  // Map key → header check result (per-sheet gate cho nút sync).
  const headerByKey = new Map<string, HeaderCheckResult>();
  if (preview) {
    for (const hc of preview.headerChecks) headerByKey.set(hc.key, hc);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">AOS Sheet · Bản COPY của nhóm {workspaceName ? `"${workspaceName}"` : ''}</h2>
        <p className="text-sm text-secondary mt-1">
          LKCRM ghi số vào một <b>bản COPY</b> của Google Sheet mẫu để đối chiếu độ chính xác (D131). Sheet AOS thật vẫn do ProjectOS ghi — LKCRM tuyệt đối không đụng.
        </p>
      </div>

      {/* K7c-γ · V2 · D128c — DẢI ĐỎ đổi link. Cờ ở DB, tải lại trang vẫn còn. */}
      {showLinkAlert && (
        <div
          role="alert"
          className="rounded-lg border-2 border-status-bad-line bg-status-bad-bg p-4 text-sm text-status-bad-fg"
        >
          <div className="flex items-start gap-3">
            <div className="flex-1 space-y-2">
              <div className="font-semibold">
                CHÚ Ý: Link Sheet đã ĐỔI — bấm X để tắt cảnh báo này
              </div>
              <ul className="list-disc ml-5 space-y-1 text-xs">
                <li>Sheet <b>cũ</b> đã <b>thôi được cập nhật</b> — LKCRM chỉ ghi vào sheet mới.</li>
                <li>Sheet <b>mới</b> phải được <b>share cho robot</b> ({ROBOT_EMAIL}) với quyền Editor, không thì lần sync tới sẽ báo lỗi PERMISSION_DENIED.</li>
                <li>LKCRM đã <b>đóng dấu vân tay mới</b> lên sheet này (developerMetadata cấp spreadsheet). Nếu đổi lần nữa, dải cảnh báo sẽ hiện lại.</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={onDismissAlert}
              disabled={busy === 'dismiss'}
              aria-label="Tắt cảnh báo đổi link"
              className="shrink-0 rounded-md border border-status-bad-line bg-white px-3 py-1 text-lg font-bold text-status-bad-fg hover:bg-status-bad-bg disabled:opacity-50"
            >
              {busy === 'dismiss' ? '…' : '×'}
            </button>
          </div>
        </div>
      )}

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
            Dán link mới ở dưới và bấm Xem trước để đổi. Khi đổi, dải cảnh báo đỏ sẽ hiện ở trên cùng và chỉ tắt bằng nút <b>×</b>.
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

          {/* K7c-γ · V3 · D129c — kiểm HEADER 4 hợp đồng, hiện TỪNG DÒNG per sheet */}
          <div className="text-sm">
            <div className="font-semibold mb-1">Kiểm header hợp đồng ({preview.headerChecks.length} sheet):</div>
            <ul className="space-y-1 list-none ml-0">
              {preview.headerChecks.map((hc) => (
                <li key={hc.key} className="text-xs">
                  {hc.ok ? (
                    <span>
                      <span className="text-status-good-fg font-semibold">[OK]</span>{' '}
                      <code>{hc.sheet}</code> — OK (R{hc.headerRow})
                    </span>
                  ) : (
                    <span>
                      <span className="text-data-neg font-semibold">[LỆCH]</span>{' '}
                      <code>{hc.sheet}</code> —{' '}
                      <span className="text-data-neg">
                        thiếu cột [{hc.missing.join(', ') || '(không parse được)'}]
                      </span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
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
            {!canConfirm && preview.projectOsSignal.hasSignal && (
              <div className="mt-2 text-xs text-data-neg">
                Có dấu hiệu ProjectOS ⇒ mặc định KHÔNG cho bật (D131c) — nếu vẫn chắc chắn, hỏi Master.
              </div>
            )}
          </div>
        </div>
      )}

      {(confirmed || (currentSheetId && !preview)) && (
        <div className="rounded-lg border border-status-good-line bg-status-good-bg p-4 space-y-3">
          <div className="text-sm font-semibold text-status-good-fg">
            {confirmed
              ? `Đã đóng dấu vân tay và lưu Sheet ID: ${confirmed.sheetId}`
              : 'Workspace đã liên kết với sheet — bấm nút bên dưới để đồng bộ theo sheet đích.'}
          </div>

          {/* K7c-γ · V1 · MỘT CỬA SYNC — render N nút TỪ BẢNG khai, không gõ tay */}
          <div className="flex flex-wrap gap-2">
            {syncTargets.map((t) => {
              const hc = headerByKey.get(t.key);
              const headerLocked = hc != null && !hc.ok;
              const disabled = busy != null || headerLocked;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onSync(t.key)}
                  disabled={disabled}
                  title={
                    headerLocked && !hc.ok
                      ? `Header lệch — thiếu cột [${hc.missing.join(', ')}]`
                      : t.description
                  }
                  className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {busy === 'sync' ? '…' : t.label}
                </button>
              );
            })}
          </div>
          <div className="text-xs text-secondary">
            {syncTargets.length} target khai trong <code>SYNC_TARGET_META</code> — thêm sheet mới = thêm một dòng ở <code>src/lib/aos-sheet/sync-targets.ts</code>, không sửa UI.
          </div>
        </div>
      )}

      {Object.entries(syncReports).map(([key, rpt]) => (
        <div
          key={key}
          className="rounded-lg border border-decorative bg-surface-panel p-4 space-y-2"
        >
          <div className="text-sm font-semibold">Kết quả sync {rpt.sheet || key}</div>
          <div className="text-sm">
            Thêm <b>{rpt.rowsInserted}</b> dòng · cập nhật <b>{rpt.rowsUpdated}</b> dòng · ghi <b>{rpt.cellsWritten}</b> ô
          </div>
          {rpt.notes.length > 0 && (
            <ul className="text-xs text-secondary space-y-1 list-disc ml-5">
              {rpt.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          {rpt.warnings.length > 0 && (
            <div className="rounded bg-status-bad-bg p-2 text-xs text-status-bad-fg space-y-1">
              {rpt.warnings.map((w, i) => (
                <div key={i}>! {w}</div>
              ))}
            </div>
          )}
          {rpt.counters && Object.keys(rpt.counters).length > 0 && (
            <div className="text-xs text-secondary">
              Counter tách nhãn:{' '}
              {Object.entries(rpt.counters)
                .map(([k, v]) => `${k}=${v}`)
                .join(' · ')}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
