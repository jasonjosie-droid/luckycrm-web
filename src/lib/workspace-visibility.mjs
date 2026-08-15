// Workspace visibility · K12 (D97 · 2026-08-16).
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar. Lý do giống
// `pick-prev.mjs` / `formulas.mjs`: tests/*.test.mjs chạy Node ESM thô, KHÔNG
// bundle TS được — nếu để `.ts` thì test phải MIRROR INLINE, drift theo
// [[feedback_second_copy_always_drifts]] (LUẬT MẸ). Đường tránh: 1 nguồn
// `.mjs`, cả TS lẫn tests đều import từ đây.
//
// Tên gốc `workspace-visibility` — KHÔNG có `workspace-visibility.ts` cùng
// thư mục ([[feedback_mjs_ts_sibling_basename_collision]] · luật 8e).
//
// Contract: `filterVisibleWorkspaces(items, getSlug, { isSystem, hiddenSlug })`
// trả về mảng lọc — bỏ item có slug === hiddenSlug khi !isSystem. Khi
// isSystem giữ nguyên tất cả (D45: Mastermind nhìn xuyên nhóm).
//
// 🟥 CẤM hard-code chuỗi hằng (RULE-3) ở đây — caller phải truyền
// `SYSTEM_ROOT_SLUG` từ `./lpp-token` để không đẻ bản thứ hai của hằng.
// Hằng ĐÚNG NGHĨA chỉ có 1 nguồn: `src/lib/lpp-token.ts`.

/**
 * @param {string} slug
 * @param {{ isSystem: boolean, hiddenSlug: string }} opts
 * @returns {boolean}
 */
export function isWorkspaceVisible(slug, opts) {
  if (opts.isSystem) return true;
  return slug !== opts.hiddenSlug;
}

/**
 * @template T
 * @param {ReadonlyArray<T>} items
 * @param {(item: T) => string} getSlug
 * @param {{ isSystem: boolean, hiddenSlug: string }} opts
 * @returns {T[]}
 */
export function filterVisibleWorkspaces(items, getSlug, opts) {
  if (opts.isSystem) return items.slice();
  const hidden = opts.hiddenSlug;
  return items.filter((item) => getSlug(item) !== hidden);
}
