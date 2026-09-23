// Effective workspace decision · HF-WS-SOURCE (D109·D110 · 2026-08-17).
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar. Lý do giống
// `workspace-visibility.mjs` / `pick-prev.mjs` / `formulas.mjs`:
// tests/*.test.mjs chạy Node ESM thô, KHÔNG bundle TS — nếu để logic
// quyết định trong `.ts` thì test phải MIRROR INLINE, drift theo
// [[feedback_second_copy_always_drifts]] (LUẬT MẸ) và ghim hàm gốc
// theo [[feedback_test_guard_reads_source]] (luật 8d).
//
// Tên gốc `effective-workspace` — KHÔNG có `effective-workspace.ts` cùng
// thư mục ([[feedback_mjs_ts_sibling_basename_collision]] · luật 8e).
// Hàm I/O nằm ở `effective-workspace-lookup.ts` (tên khác basename).
//
// D109 · D110 (17/08): bug hai bộ giải mã workspace. Trước fix:
//   - resolveActiveWorkspace (workspace.ts) LỌC system-root khi non-SYSTEM
//   - getEffectiveRole / scopeWorkspaceId / access.ts 3 hàm ĐỌC cookie THÔ,
//     KHÔNG lọc ⇒ cookie kẹt system-root cho Founder thường → nạp data
//     nhóm khác + gate bằng vai ở workspace khác ⇒ 404 + leo thang quyền
//     qua cookie cũ.
//
// Hàm thuần này là QUYẾT ĐỊNH duy nhất, mọi cửa non-SYSTEM đọc cookie phải
// đi qua đây (RULE-3 · cấm chép luật lọc lần thứ sáu).
//
// 🟥 D464 (Block 2a · cross-tenant removal) ĐẢO vế cross-tenant của D45:
// `isElevated === true` KHÔNG còn "giữ nguyên cookie thô" (đó là lỗ nhìn xuyên
// tenant qua cookie giả). Elevated nay được VALIDATE cookie theo membership y
// như non-SYSTEM, chỉ khác là GIỮ wsRole 'SYSTEM' (role-tier là Block 2b).
// Non-SYSTEM ⇒ LỌC CẢ HAI nhánh (cookie-match và fallback) — fallback không
// lọc là bẫy đã có sẵn trong `getEffectiveRole`.

/**
 * Quyết định workspace hiệu dụng cho một phiên, đã lọc `hiddenSlug` cho
 * non-SYSTEM. Hàm thuần, không I/O — I/O layer nạp memberships/cookie ở
 * `effective-workspace-lookup.ts` rồi truyền vào.
 *
 * @param {{
 *   isElevated: boolean,
 *   cookieWsId: number | null,
 *   memberships: ReadonlyArray<{ workspace: { id: number, slug: string }, role: string, isDefault: boolean }>,
 *   hiddenSlug: string,
 * }} inputs
 * @returns {{ wsId: number | null, wsRole: string | null }}
 */
export function pickEffectiveWorkspace(inputs) {
  const { isElevated, cookieWsId, memberships, hiddenSlug } = inputs;

  // Nhánh elevated (D464 · Block 2a + D458 · Block 2b): elevated được scope vào
  // workspace nó THỰC SỰ là member — cookie thô/giả KHÔNG còn cấp sight sang
  // tenant khác. Validate cookie theo membership y như non-elevated (cookie-match
  // → ws đó; else membership mặc định; else null). wsRole nay là VAI THẬT của
  // membership (D458 · Block 2b: KHÔNG còn stamp 'SYSTEM' — không có tier trên
  // FOUNDER; năng lực elevated gác riêng bằng session.isElevated). KHÔNG lọc
  // hiddenSlug ở nhánh này — số phận system-root là Task C (gắn §1-G).
  if (isElevated) {
    if (cookieWsId != null) {
      const match = memberships.find((m) => m.workspace.id === cookieWsId);
      if (match) return { wsId: match.workspace.id, wsRole: match.role };
    }
    const preferred = memberships.find((m) => m.isDefault) || memberships[0];
    return preferred
      ? { wsId: preferred.workspace.id, wsRole: preferred.role }
      : { wsId: null, wsRole: null };
  }

  // Nhánh non-SYSTEM: LỌC hiddenSlug TRƯỚC khi match hoặc fallback (D110).
  const visible = memberships.filter((m) => m.workspace.slug !== hiddenSlug);

  // Nhánh cookie-match: nếu cookie trỏ tới một membership HIỂN THỊ ⇒ dùng.
  // Cookie trỏ hiddenSlug (kẹt) hoặc workspace không phải membership hợp lệ
  // ⇒ coi như không có active ws ⇒ rơi xuống fallback ĐÃ LỌC.
  if (cookieWsId != null) {
    const match = visible.find((m) => m.workspace.id === cookieWsId);
    if (match) {
      return { wsId: match.workspace.id, wsRole: match.role };
    }
  }

  // Nhánh fallback: membership đầu tiên ĐÃ LỌC (isDefault desc, createdAt asc
  // được I/O layer đảm bảo). Không có ⇒ null (deny fail-safe).
  if (visible.length === 0) return { wsId: null, wsRole: null };
  const preferred = visible.find((m) => m.isDefault) || visible[0];
  return { wsId: preferred.workspace.id, wsRole: preferred.role };
}
