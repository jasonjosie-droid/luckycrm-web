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
// Contract: `filterVisibleWorkspaces(items, getSlug, { isElevated, hiddenSlug })`
// trả về mảng lọc — bỏ item có slug === hiddenSlug cho MỌI session.
// 🟥 D464 (Block 2a · cross-tenant removal) ĐẢO vế cross-tenant của D45: elevated
// (isElevated) KHÔNG còn "nhìn xuyên nhóm" — hiddenSlug bị lọc cho tất cả. `isElevated`
// còn trong chữ ký (vestigial · quyết định gỡ hẳn helper vs pure-passthrough là
// Task C sau §1-G data call; role-tier là Block 2b).
//
// 🟥 CẤM hard-code chuỗi hằng (RULE-3) ở đây — caller phải truyền
// `SYSTEM_ROOT_SLUG` từ `./lpp-token` để không đẻ bản thứ hai của hằng.
// Hằng ĐÚNG NGHĨA chỉ có 1 nguồn: `src/lib/lpp-token.ts`.

/**
 * @param {string} slug
 * @param {{ isElevated: boolean, hiddenSlug: string }} opts
 * @returns {boolean}
 */
export function isWorkspaceVisible(slug, opts) {
  // D464 (Block 2a): no isElevated→see-all bypass — hiddenSlug hidden for everyone.
  return slug !== opts.hiddenSlug;
}

/**
 * @template T
 * @param {ReadonlyArray<T>} items
 * @param {(item: T) => string} getSlug
 * @param {{ isElevated: boolean, hiddenSlug: string }} opts
 * @returns {T[]}
 */
export function filterVisibleWorkspaces(items, getSlug, opts) {
  // D464 (Block 2a): no isElevated→see-all bypass — hiddenSlug filtered for everyone.
  const hidden = opts.hiddenSlug;
  return items.filter((item) => getSlug(item) !== hidden);
}
