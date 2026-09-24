// Effective workspace decision · HF-WS-SOURCE (D109·D110 · 2026-08-17).
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar. Lý do giống
// `pick-prev.mjs` / `formulas.mjs`: tests/*.test.mjs chạy Node ESM thô,
// KHÔNG bundle TS — nếu để logic quyết định trong `.ts` thì test phải
// MIRROR INLINE, drift theo [[feedback_second_copy_always_drifts]] (LUẬT MẸ)
// và ghim hàm gốc theo [[feedback_test_guard_reads_source]] (luật 8d).
//
// Tên gốc `effective-workspace` — KHÔNG có `effective-workspace.ts` cùng
// thư mục ([[feedback_mjs_ts_sibling_basename_collision]] · luật 8e).
// Hàm I/O nằm ở `effective-workspace-lookup.ts` (tên khác basename).
//
// D109 · D110 (17/08): bug hai bộ giải mã workspace. Trước fix:
//   - resolveActiveWorkspace (workspace.ts) LỌC một slug ẩn khi non-SYSTEM
//   - getEffectiveRole / scopeWorkspaceId / access.ts 3 hàm ĐỌC cookie THÔ,
//     KHÔNG validate ⇒ cookie kẹt workspace khác cho Founder thường → nạp data
//     nhóm khác + gate bằng vai ở workspace khác ⇒ 404 + leo thang quyền
//     qua cookie cũ.
//
// Hàm thuần này là QUYẾT ĐỊNH duy nhất, mọi cửa đọc cookie phải đi qua đây
// (RULE-3 · cấm chép luật lọc lần thứ sáu).
//
// 🟥 D464 (Block 2a · cross-tenant removal) đã bỏ vế "elevated giữ cookie thô"
// (lỗ nhìn xuyên tenant). Block 5 (D469) xoá workspace ẩn system-root ⇒ không
// còn slug nào để lọc: mọi phiên (elevated hay không) được scope vào workspace
// nó THỰC SỰ là member, wsRole = VAI THẬT của membership (D470 · D458 — không
// có tier trên FOUNDER; năng lực elevated gác riêng bằng session.isElevated,
// KHÔNG override rank ở đây).

/**
 * Quyết định workspace hiệu dụng cho một phiên từ memberships THẬT. Hàm thuần,
 * không I/O — I/O layer nạp memberships/cookie ở `effective-workspace-lookup.ts`
 * rồi truyền vào. Base query (findMany where userId) đã scope theo membership,
 * nên không có đường thấy workspace không phải member.
 *
 * @param {{
 *   cookieWsId: number | null,
 *   memberships: ReadonlyArray<{ workspace: { id: number, slug: string }, role: string, isDefault: boolean }>,
 * }} inputs
 * @returns {{ wsId: number | null, wsRole: string | null }}
 */
export function pickEffectiveWorkspace(inputs) {
  const { cookieWsId, memberships } = inputs;

  // Cookie-match: cookie trỏ tới một membership hợp lệ ⇒ dùng (validate theo
  // membership — không tin cookie thô = lỗ cross-tenant cũ). wsRole = vai THẬT.
  if (cookieWsId != null) {
    const match = memberships.find((m) => m.workspace.id === cookieWsId);
    if (match) return { wsId: match.workspace.id, wsRole: match.role };
  }

  // Fallback: membership mặc định (isDefault desc, createdAt asc do I/O layer
  // đảm bảo), else membership đầu, else null (deny fail-safe).
  if (memberships.length === 0) return { wsId: null, wsRole: null };
  const preferred = memberships.find((m) => m.isDefault) || memberships[0];
  return { wsId: preferred.workspace.id, wsRole: preferred.role };
}
