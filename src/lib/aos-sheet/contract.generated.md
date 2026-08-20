# AOS Sheet Contract — 8 năng lực (4 client + 4 server endpoint) (SINH RA · D148 §5 · CẤM gõ tay)

> Nguồn: `src/lib/aos-sheet/contract.ts` · Sinh bằng: `node scripts/gen-contract.mjs --source aos-sheet`
> Cập nhật: chỉnh `AOS_SHEET_CONTRACTS` trong `.ts` rồi chạy lại lệnh trên. **CẤM sửa tay file này.**

## Bảng hợp đồng

| # | Muốn gì | Gọi cái nào | Khai danh tính | Nhận lại | Bị từ chối khi nào | Locks | M (server/client) |
|---|---------|-------------|----------------|----------|--------------------|-------|-------------------|
| 1 | Client · preview Google Sheet trước khi confirm (kiểm 4 header + fingerprint + ProjectOS signal · KHÔNG bật ghi) | `previewSheet(url: string) => Promise<PreviewResult \| ApiError>` · `src/lib/aos-sheet/client.ts` | server: session-cookie+role-tier · client: none | PreviewResult \| ApiError · ok: {ok:true, sheetId, title, sheetTitles[], fingerprint, projectOsSignal, headerChecks[], currentSheetId} · fail: {ok:false, error, message?} | 403 · forbidden (server checkApiRole("FOUNDER") không pass) · 400 · invalid-url (URL không parse được sheetId) · 400 · no-active-workspace (không có active workspace) | authn, ws, role | M2/M1 |
| 2 | Client · confirm sheet (đóng dấu fingerprint + lưu Workspace.sheetId · bật ghi) | `confirmSheet(url: string) => Promise<ConfirmResult \| ApiError>` · `src/lib/aos-sheet/client.ts` | server: session-cookie+role-tier · client: none | ConfirmResult \| ApiError · ok: {ok:true, sheetId, workspaceId, linkChanged} · fail: {ok:false, error, message?} | 403 · forbidden (server checkApiRole("FOUNDER") không pass) · 400 · not-confirmed (body.confirmed !== true (D131c cần xác nhận tường minh)) · 400 · invalid-url (URL không parse được sheetId) · 400 · no-active-workspace (không có active workspace) · 409 · sheet-id-conflict (sheetId đã dùng bởi workspace khác (D107 lớp 3)) | authn, ws, role | M2/M1 |
| 3 | Client · tắt dải cảnh báo "đã đổi link Sheet" (D128c · cờ sống trong DB · CẤM sessionStorage/timer) | `dismissLinkAlert() => Promise<DismissResult \| ApiError>` · `src/lib/aos-sheet/client.ts` | server: session-cookie+role-tier · client: none | DismissResult \| ApiError · ok: {ok:true} · fail: {ok:false, error, message?} | 403 · forbidden (server checkApiRole("FOUNDER") không pass) · 400 · no-active-workspace (không có active workspace) | authn, ws, role | M2/M1 |
| 4 | Client · sync 1 target (Funds/Project/CommissionA/AdsCost) tới Google Sheet · đọc SYNC_TARGETS bảng khai | `syncTarget(targetKey: string) => Promise<SyncResult \| ApiError>` · `src/lib/aos-sheet/client.ts` | server: session-cookie+role-tier · client: none | SyncResult \| ApiError · ok: {ok:true, report: WriteReport} — rowsInserted, cellsWritten, warnings, notes, counters · fail: {ok:false, error, message?} | 403 · forbidden (server checkApiRole("FOUNDER") không pass) · 404 · unknown-target (targetKey không có trong SYNC_TARGETS (Funds/Project/CommissionA/AdsCost)) · 400 · no-active-workspace (không có active workspace) · 400 · sheet-not-linked (Workspace.sheetId chưa confirm (chưa đóng fingerprint)) · 500 · writer-error (runtime writer throw (D107 lớp 4 · lock advisory pg_try_advisory_lock)) | authn, ws, role | M2/M1 |
| 5 | Server · POST /api/aos-sheet/preview — route handler cho previewSheet client (gate FOUNDER · đọc TRƯỚC · KHÔNG ghi) | `POST(req: Request) => Promise<Response>` · `src/app/api/aos-sheet/preview/route.ts` | server: session-cookie+role-tier · client: none | Response (JSON) · ok: {ok:true, sheetId, title, sheetTitles[], fingerprint, projectOsSignal, headerChecks[4], currentSheetId} · fail: Response 401/403/400 {ok:false, error} | 403 · forbidden (checkApiRole("FOUNDER") không pass) · 400 · invalid-url (body.url không parse được sheetId) · 400 · no-active-workspace (không có active workspace) | authn, ws, role | M2/M3 |
| 6 | Server · POST /api/aos-sheet/confirm — đóng fingerprint + lưu Workspace.sheetId (D107 lớp 3 UNIQUE) | `POST(req: Request) => Promise<Response>` · `src/app/api/aos-sheet/confirm/route.ts` | server: session-cookie+role-tier · client: none | Response (JSON) · ok: {ok:true, sheetId, workspaceId, linkChanged} · fail: Response 401/403/400/409 {ok:false, error} | 403 · forbidden (checkApiRole("FOUNDER") không pass) · 400 · not-confirmed (body.confirmed !== true (D131c)) · 400 · invalid-url (URL không parse được sheetId) · 400 · no-active-workspace (không có active workspace) · 409 · sheet-id-conflict (sheetId đã dùng bởi workspace khác (Prisma P2002 UNIQUE)) | authn, ws, role | M2/M3 |
| 7 | Server · POST /api/aos-sheet/dismiss-alert — ghi Workspace.sheetLinkAlertDismissedAt (cờ sống trong DB · D128c) | `POST() => Promise<Response>` · `src/app/api/aos-sheet/dismiss-alert/route.ts` | server: session-cookie+role-tier · client: none | Response (JSON) · ok: {ok:true} · fail: Response 401/403/400 {ok:false, error} | 403 · forbidden (checkApiRole("FOUNDER") không pass) · 400 · no-active-workspace (không có active workspace) | authn, ws, role | M2/M3 |
| 8 | Server · POST /api/aos-sheet/sync/[target] — MỘT CỬA sync 4 writer key (Funds/Project/CommissionA/AdsCost · D133b · RULE-3) | `POST(req: Request, {params: Promise<{target: string}>}) => Promise<Response>` · `src/app/api/aos-sheet/sync/[target]/route.ts` | server: session-cookie+role-tier · client: none | Response (JSON) · ok: {ok:true, report: WriteReport} · fail: Response 401/403/404/400/500 {ok:false, error, message?, target?} | 403 · forbidden (checkApiRole("FOUNDER") không pass) · 404 · unknown-target (target không có trong SYNC_TARGETS) · 400 · no-active-workspace (không có active workspace) · 400 · sheet-not-linked (Workspace.sheetId vắng (chưa confirm)) · 500 · writer-error (writer throw runtime error) | authn, ws, role | M2/M3 |

## Câu THỪA KẾ (D148 §7)

> **Route khác / hàm khác muốn dùng năng lực này thì IMPORT GÌ, TỪ ĐÂU, KHAI DANH TÍNH GÌ, và BỊ TỪ CHỐI KHI NÀO?**

```ts
import type { AOS_SHEET_CONTRACTS } from '@/lib/aos-sheet/contract';
```

Consumer server-side gọi trực tiếp symbol trong cột "Gọi cái nào":
```ts
import { previewSheet, confirmSheet, dismissLinkAlert, syncTarget } from '@/lib/aos-sheet/client';
```

File contract KHÔNG server-only (chỉ type-only ref sync-targets). Client hàm sống ở `@/lib/aos-sheet/client` (đã 'use client'). Server route handler sống trong `/api/aos-sheet/*` (path lấy từ `AOS_SHEET_ENDPOINTS`).
