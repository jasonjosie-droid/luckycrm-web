'use client';

// K7c-γ-FIX-2 · D148 · HỢP ĐỒNG TRAO ĐỔI CLIENT ↔ AOS-SHEET
// (bản mẫu cho K14 kiểm kê "dễ điều chuyển" nghĩa 2)
//
// ─── HEADER 4 VẾ (K14 sẽ grep chính 4 nhãn dưới đây, giữ CHÍNH XÁC) ───────
//
// AI lấy được:
//   Mọi CLIENT COMPONENT trong LKCRM cần trigger một endpoint của miền
//   `/api/aos-sheet/*` — hôm nay chỉ tab 5 của /settings/catalog dùng
//   (AosSheetTab.tsx), nhưng đường dùng đúng cho consumer thứ hai là
//   `import { syncTarget } from '@/lib/aos-sheet/client'` — 1 dòng, 0
//   chép JSX, 0 import chéo route. Server code (route handler · writer)
//   KHÔNG dùng file này: chúng gọi `writeToSheet` + `SYNC_TARGETS` thẳng.
//
// LẤY ĐƯỢC GÌ:
//   4 hàm hành động (`previewSheet` · `confirmSheet` · `dismissLinkAlert`
//   · `syncTarget`) mỗi hàm trả `Promise<Result | ApiError>` với discriminated
//   union `{ ok: true, ... } | { ok: false, error, message? }`. Kiểu union
//   này khớp mọi response của 4 route trong `/api/aos-sheet/*`. Kèm bảng
//   khai `AOS_SHEET_ENDPOINTS` (4 khoá) để consumer tra path nếu cần dùng
//   trực tiếp (VD: hiển thị đường dẫn trong tooltip debug — hiếm).
//
// ĐIỀU KIỆN:
//   Cả 4 endpoint đều gate FOUNDER+ ở MÁY CHỦ (`checkApiRole('FOUNDER')`
//   trong từng route handler). Client KHÔNG cần truyền `session` /
//   `workspaceId` — server tự đọc từ cookie phiên và `resolveEffective
//   WorkspaceId(session)`. Truyền `workspaceId` từ client SẼ BỊ BỎ QUA
//   (RULE-2 · HF-WS-SOURCE · workspaceId chỉ do phiên máy chủ quyết).
//   Consumer chỉ cần: đã đăng nhập, workspace hiện tại của phiên là ws
//   đích. Không có "sync giúp workspace khác" bằng URL trick.
//
// RANH GIỚI RUNTIME:
//   File này CLIENT-SAFE — `'use client'` đứng đầu, 0 import từ:
//     · `@/lib/db` / `prisma` (server-only)
//     · `./writer` · `./writers/*` · `./sync-targets` · `./preflight` ·
//       `./ensure-funds-months` (server-only, kéo Prisma vào)
//     · `@/app/api/*` (import chéo route · K9a cấm)
//   HAI CỬA riêng, KHÔNG BARREL: một cửa server (writer + sync-targets),
//   một cửa client (file này). Barrel `@/lib/aos-sheet/index.ts` sẽ kéo
//   server dep vào bundle client — CẤM dựng (đúng nợ đang có với
//   `@/lib/treasury`). Guard γ (y) kiểm mọi ranh giới trên.

export const AOS_SHEET_ENDPOINTS = {
  preview:      '/api/aos-sheet/preview',
  confirm:      '/api/aos-sheet/confirm',
  dismissAlert: '/api/aos-sheet/dismiss-alert',
  // `sync` là prefix — hoàn chỉnh với `/${target}` (dynamic route [target]).
  sync:         '/api/aos-sheet/sync',
} as const;

// ── KIỂU TRẢ VỀ ─────────────────────────────────────────────────────────
export type ApiError = { ok: false; error: string; message?: string };

export type FingerprintStatus = 'match' | 'mismatch' | 'not-stamped';

export type HeaderCheckResult =
  | { key: string; sheet: string; ok: true; headerRow: number }
  | {
      key: string;
      sheet: string;
      ok: false;
      missing: string[];
      found: string[];
      error: string;
    };

export type PreviewResult = {
  ok: true;
  sheetId: string;
  title: string;
  sheetTitles: string[];
  fingerprint: { status: FingerprintStatus; workspaceId?: number };
  projectOsSignal: { hasSignal: boolean; sample: string | null };
  headerChecks: HeaderCheckResult[];
  currentSheetId: string | null;
};

export type ConfirmResult = {
  ok: true;
  sheetId: string;
  workspaceId: number;
  linkChanged: boolean;
};

export type DismissResult = { ok: true };

export type WriteReport = {
  sheet: string;
  rowsInserted: number;
  rowsUpdated: number;
  cellsWritten: number;
  warnings: string[];
  notes: string[];
  counters?: Record<string, number>;
};

export type SyncResult = { ok: true; report: WriteReport };

// ── FETCH RIÊNG · dùng chung 4 hàm hành động (RULE-3) ───────────────────
async function callAosApi<T>(path: string, body?: unknown): Promise<T | ApiError> {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return r.json();
}

// ── HÀM HÀNH ĐỘNG ───────────────────────────────────────────────────────
export async function previewSheet(url: string): Promise<PreviewResult | ApiError> {
  return callAosApi<PreviewResult>(AOS_SHEET_ENDPOINTS.preview, { url });
}

export async function confirmSheet(url: string): Promise<ConfirmResult | ApiError> {
  return callAosApi<ConfirmResult>(AOS_SHEET_ENDPOINTS.confirm, {
    url,
    confirmed: true,
  });
}

export async function dismissLinkAlert(): Promise<DismissResult | ApiError> {
  return callAosApi<DismissResult>(AOS_SHEET_ENDPOINTS.dismissAlert);
}

export async function syncTarget(targetKey: string): Promise<SyncResult | ApiError> {
  return callAosApi<SyncResult>(
    `${AOS_SHEET_ENDPOINTS.sync}/${encodeURIComponent(targetKey)}`,
  );
}
