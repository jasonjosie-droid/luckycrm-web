// K14z-γ-2b · V3 · D148 §4 · HỢP ĐỒNG 5 CỘT · AOS-SHEET FAMILY (8 năng lực).
//
// 4 HÀM CLIENT (aos-sheet/client.ts) + 4 ENDPOINT SERVER (/api/aos-sheet/*).
// Client hàm: identifier trần (ref: <symbol>) · tsc canh signature.
// Server endpoint: writer key (chuỗi) + `SYNC_TARGETS` type-only ref cho
// 1 entry đại diện tầng sync (client CẤM kéo Prisma vào bundle).
//
// ARCHITECTURE_CONTRACT §5 (L232) — luật HAI CỬA + BẪY BUNDLE CLIENT:
//   · aos-sheet/client.ts đã 'use client' (cửa client)
//   · aos-sheet/writer.ts + sync-targets.ts kéo Prisma (cửa server)
//   · file này (contract.ts) là ARTIFACT phía SERVER — client cần KIỂU ⇒
//     `import type { AOS_SHEET_CONTRACTS }` runtime-erased; cần GIÁ TRỊ ⇒
//     đọc bản SINH RA (contract.generated.md).
//   · KHÔNG dùng 'server-only' vì file KHÔNG import runtime Prisma (chỉ
//     `import type` từ sync-targets · runtime-erased do tsconfig.isolatedModules).
//
// §4.1 hai trục rời: locks (khoá THẬT §2.3) + m (M-code CƯỠNG CHẾ ĐƯỜNG ĐI).
// §4.2 M3 = ranh giới runtime, KHÔNG danh tính thô.

import type { ContractEntry } from '../contract-types';
import {
  previewSheet,
  confirmSheet,
  dismissLinkAlert,
  syncTarget,
  AOS_SHEET_ENDPOINTS,
} from './client';
// Type-only import cho server writer registry — runtime-erased bằng
// tsconfig.isolatedModules (γ-α landmine 2 đã ghi trong client.ts:126).
import type { SYNC_TARGETS, SyncTargetKey } from './sync-targets';

// Guard tsc canh AOS_SHEET_ENDPOINTS còn 4 khoá đúng — thay endpoint = tsc ĐỎ contract.
const _AOS_ENDPOINTS_REF = AOS_SHEET_ENDPOINTS;
export type _SyncTargetsRef = typeof SYNC_TARGETS;
export type _SyncTargetKeyRef = SyncTargetKey;

// 8 năng lực: 4 client hàm + 4 server endpoint.
// Server endpoint dùng writer key (chuỗi) làm identifier — không có runtime
// symbol client-safe cho route handler.
export const AOS_SHEET_CONTRACTS: readonly ContractEntry[] = [
  // ═══ 4 CLIENT HÀM (aos-sheet/client.ts) ═══
  {
    want: 'Client · preview Google Sheet trước khi confirm (kiểm 4 header + fingerprint + ProjectOS signal · KHÔNG bật ghi)',
    callee: {
      module: 'src/lib/aos-sheet/client.ts',
      symbol: 'previewSheet',
      signature: '(url: string) => Promise<PreviewResult | ApiError>',
      ref: previewSheet,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'PreviewResult | ApiError',
      okShape: '{ok:true, sheetId, title, sheetTitles[], fingerprint, projectOsSignal, headerChecks[], currentSheetId}',
      failShape: '{ok:false, error, message?}',
    },
    refuses: [
      { when: 'server checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'URL không parse được sheetId', status: 400, error: 'invalid-url' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M1' },
  },
  {
    want: 'Client · confirm sheet (đóng dấu fingerprint + lưu Workspace.sheetId · bật ghi)',
    callee: {
      module: 'src/lib/aos-sheet/client.ts',
      symbol: 'confirmSheet',
      signature: '(url: string) => Promise<ConfirmResult | ApiError>',
      ref: confirmSheet,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'ConfirmResult | ApiError',
      okShape: '{ok:true, sheetId, workspaceId, linkChanged}',
      failShape: '{ok:false, error, message?}',
    },
    refuses: [
      { when: 'server checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'body.confirmed !== true (D131c cần xác nhận tường minh)', status: 400, error: 'not-confirmed' },
      { when: 'URL không parse được sheetId', status: 400, error: 'invalid-url' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
      { when: 'sheetId đã dùng bởi workspace khác (D107 lớp 3)', status: 409, error: 'sheet-id-conflict' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M1' },
  },
  {
    want: 'Client · tắt dải cảnh báo "đã đổi link Sheet" (D128c · cờ sống trong DB · CẤM sessionStorage/timer)',
    callee: {
      module: 'src/lib/aos-sheet/client.ts',
      symbol: 'dismissLinkAlert',
      signature: '() => Promise<DismissResult | ApiError>',
      ref: dismissLinkAlert,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'DismissResult | ApiError',
      okShape: '{ok:true}',
      failShape: '{ok:false, error, message?}',
    },
    refuses: [
      { when: 'server checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M1' },
  },
  {
    want: 'Client · sync 1 target (Funds/Project/CommissionA/AdsCost) tới Google Sheet · đọc SYNC_TARGETS bảng khai',
    callee: {
      module: 'src/lib/aos-sheet/client.ts',
      symbol: 'syncTarget',
      signature: '(targetKey: string) => Promise<SyncResult | ApiError>',
      ref: syncTarget,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'SyncResult | ApiError',
      okShape: '{ok:true, report: WriteReport} — rowsInserted, cellsWritten, warnings, notes, counters',
      failShape: '{ok:false, error, message?}',
    },
    refuses: [
      { when: 'server checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'targetKey không có trong SYNC_TARGETS (Funds/Project/CommissionA/AdsCost)', status: 404, error: 'unknown-target' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
      { when: 'Workspace.sheetId chưa confirm (chưa đóng fingerprint)', status: 400, error: 'sheet-not-linked' },
      { when: 'runtime writer throw (D107 lớp 4 · lock advisory pg_try_advisory_lock)', status: 500, error: 'writer-error' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M1' },
  },
  // ═══ 4 SERVER ENDPOINT (/api/aos-sheet/* · route handler bên trong /app/api/) ═══
  // KHÔNG có runtime symbol client-safe — dùng writer key + AOS_SHEET_ENDPOINTS
  // làm identity tường minh. `ref` giữ endpoint path (chuỗi) — tsc KHÔNG canh
  // được signature server route, chỉ canh endpoint path còn khớp AOS_SHEET_ENDPOINTS.
  {
    want: 'Server · POST /api/aos-sheet/preview — route handler cho previewSheet client (gate FOUNDER · đọc TRƯỚC · KHÔNG ghi)',
    callee: {
      module: 'src/app/api/aos-sheet/preview/route.ts',
      symbol: 'POST',
      signature: '(req: Request) => Promise<Response>',
      ref: AOS_SHEET_ENDPOINTS.preview,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Response (JSON)',
      okShape: '{ok:true, sheetId, title, sheetTitles[], fingerprint, projectOsSignal, headerChecks[4], currentSheetId}',
      failShape: 'Response 401/403/400 {ok:false, error}',
    },
    refuses: [
      { when: 'checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'body.url không parse được sheetId', status: 400, error: 'invalid-url' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Server · POST /api/aos-sheet/confirm — đóng fingerprint + lưu Workspace.sheetId (D107 lớp 3 UNIQUE)',
    callee: {
      module: 'src/app/api/aos-sheet/confirm/route.ts',
      symbol: 'POST',
      signature: '(req: Request) => Promise<Response>',
      ref: AOS_SHEET_ENDPOINTS.confirm,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Response (JSON)',
      okShape: '{ok:true, sheetId, workspaceId, linkChanged}',
      failShape: 'Response 401/403/400/409 {ok:false, error}',
    },
    refuses: [
      { when: 'checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'body.confirmed !== true (D131c)', status: 400, error: 'not-confirmed' },
      { when: 'URL không parse được sheetId', status: 400, error: 'invalid-url' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
      { when: 'sheetId đã dùng bởi workspace khác (Prisma P2002 UNIQUE)', status: 409, error: 'sheet-id-conflict' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Server · POST /api/aos-sheet/dismiss-alert — ghi Workspace.sheetLinkAlertDismissedAt (cờ sống trong DB · D128c)',
    callee: {
      module: 'src/app/api/aos-sheet/dismiss-alert/route.ts',
      symbol: 'POST',
      signature: '() => Promise<Response>',
      ref: AOS_SHEET_ENDPOINTS.dismissAlert,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Response (JSON)',
      okShape: '{ok:true}',
      failShape: 'Response 401/403/400 {ok:false, error}',
    },
    refuses: [
      { when: 'checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
  {
    want: 'Server · POST /api/aos-sheet/sync/[target] — MỘT CỬA sync 4 writer key (Funds/Project/CommissionA/AdsCost · D133b · RULE-3)',
    callee: {
      module: 'src/app/api/aos-sheet/sync/[target]/route.ts',
      symbol: 'POST',
      signature: '(req: Request, {params: Promise<{target: string}>}) => Promise<Response>',
      ref: AOS_SHEET_ENDPOINTS.sync,
    },
    identity: { server: 'session-cookie+role-tier', client: 'none' },
    returns: {
      type: 'Response (JSON)',
      okShape: '{ok:true, report: WriteReport}',
      failShape: 'Response 401/403/404/400/500 {ok:false, error, message?, target?}',
    },
    refuses: [
      { when: 'checkApiRole("FOUNDER") không pass', status: 403, error: 'forbidden' },
      { when: 'target không có trong SYNC_TARGETS', status: 404, error: 'unknown-target' },
      { when: 'không có active workspace', status: 400, error: 'no-active-workspace' },
      { when: 'Workspace.sheetId vắng (chưa confirm)', status: 400, error: 'sheet-not-linked' },
      { when: 'writer throw runtime error', status: 500, error: 'writer-error' },
    ],
    locks: ['authn', 'ws', 'role'],
    m: { server: 'M2', client: 'M3' },
  },
] as const;

// M1 (V6 test) nghiệm AOS_SHEET_CONTRACTS.length === 8 runtime. Compile-time
// literal-length assert bỏ qua (γ-2a CONFESS #3 · type `readonly ContractEntry[]`
// không narrow tới literal 8 · cần retype thành tuple 8T · phình không đáng).
