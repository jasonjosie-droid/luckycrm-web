// K3a-ACT-CORE · D308 (2026-08-29) — ActivityKind whitelist ĐÓNG.
//
// Sidecar .mjs + .d.mts (ARCH §5 "logic thuần" · luật 8e KHÔNG có .ts trùng
// basename cùng thư mục). Test import bằng URL path (no TS loader ở scripts/
// run-tests.mjs), TS import qua .d.mts declaration khớp.
//
// Danh mục sự kiện activity v1 (D301 MULTI:4 + PLAN §5-K3a). Đóng: thêm/xoá
// kind = quyết định sản phẩm (cần D-record + GATE G3 mở lại), KHÔNG phải
// thao tác dọn dẹp.
//
// PLAN §7 row 2: hai sổ hai vai. Sự kiện quyền (LOGIN/LOGOUT/2FA/FEATURE_GRANT
// /FOUNDER_POWER/PERMISSION_UPDATE/INVITE_ACCEPT) đã có audit() ghi vào
// AuditLog/SystemAuditLog — CẤM đưa vào danh sách dưới đây (D308 GUARD c
// dual-write). Activity view K3c ĐỌC audit-log rồi project vào view.

/** @type {readonly string[]} */
export const ACTIVITY_KINDS = Object.freeze([
  // ── LKCRM source (hooks · src/lib/activity/emit.ts) ────────────────────
  'CLOSE_BOOK_LOCK',
  'CLOSE_BOOK_UNLOCK',
  'EXPENSE_CREATE',
  'EXPENSE_EDIT',
  'FUND_CONTRIBUTION',
  'COMMISSION_ENTRY_CREATE',
  'COMMISSION_ENTRY_EDIT',
  'OFFER_STATUS_CHANGE',
  'EXPORT_SHEET_SYNC',
  'EXPORT_XLSX',
  // ── LPP source (envelope activityEvents · sync-upsert.ts records path) ──
  'LPP_GPM_PROFILE_START',
  'LPP_GPM_PROFILE_END',
  'LPP_CAMPAIGNS_PUSHED',
  'LPP_CID_VERIFIED',
  'LPP_CID_PAYMENT',
]);

/** @type {Set<string>} */
const KIND_SET = new Set(ACTIVITY_KINDS);

/** @param {unknown} v */
export function isActivityKind(v) {
  return typeof v === 'string' && KIND_SET.has(v);
}

/** @type {readonly string[]} */
export const ACTIVITY_SOURCES = Object.freeze(['lpp', 'lkcrm']);

/** @type {Set<string>} */
const SOURCE_SET = new Set(ACTIVITY_SOURCES);

/** @param {unknown} v */
export function isActivitySource(v) {
  return typeof v === 'string' && SOURCE_SET.has(v);
}

/** Cap payloadJson (bytes stringified) — flood defense P5. */
export const PAYLOAD_JSON_CAP_BYTES = 4096;

/** Cap số activityEvents per envelope call — flood defense P5 (khuôn takeWithWarn D211). */
export const ACTIVITY_EVENTS_PER_ENVELOPE_CAP = 200;
