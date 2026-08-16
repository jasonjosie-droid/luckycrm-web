// project-cockpit · Phase C bước 14b (2026-08-10) — MỘT NGUỒN chuẩn hoá domain.
//
// Trước gộp có 2 bản, cùng việc, khác phạm vi xử lý:
//   src/lib/offer-matcher.ts:20            normalizeDomain()  lowercase + www.
//   scripts/import-research-sheet.mjs:89   normDomain()       + proto/path
//   scripts/lib/topads-ref.mjs:80          normDomain()       (URL parser, cần proto)
//
// Partial unique index `(workspaceId, LOWER(landingDomain)) WHERE parentOfferId
// IS NULL AND landingDomain <> ''` chỉ chuẩn hoá CASE — KHÔNG chuẩn hoá `www.`,
// KHÔNG chuẩn hoá proto/path. Hiện an toàn CHỈ VÌ 3 đường ghi domain thật đều
// tự strip `www.` ở tầng app. Đường ghi thứ 4 quên strip là lọt lưới D7 (chống
// nhập trùng dự án). Cùng lớp lỗi computeAccountStatus từng có 2 bản (B2 sửa 1
// quên 1). Rút về đây, cả 4 đường ghi phải import từ file này.
//
// File này là `.mjs` (ESM JS) + có `.d.mts` sidecar cho TypeScript. Vì SCRIPTS
// (chạy dưới Node ESM thô) KHÔNG bundle được TS — nên canonical phải là JS,
// TS bên .ts import kèm type từ sidecar.

/**
 * Chuẩn hoá domain — union của 3 bản cũ.
 *
 * Chấp nhận:
 *   - Bare domain:  "SciSpace.com"                     → "scispace.com"
 *   - www prefix:   "www.everbee.io"                   → "everbee.io"
 *   - Full URL:     "https://www.arcads.ai/foo?a=1"    → "arcads.ai"
 *   - Proto only:   "https://arcads.ai"                → "arcads.ai"
 *   - Có port:      "example.com:8080"                 → "example.com"
 *   - Có creds:     "user:pass@example.com/x"          → "example.com"
 *   - Directional isolate (U+2066/U+2069, copy từ Google Sheets):
 *                   "⁦https://scispace.com⁩" → "scispace.com"
 *
 * Return null cho: undefined, null, non-string, empty-after-trim.
 *
 * Cấm: bản thứ 2 với cùng chữ ký. Cấm inline. Cấm chép sang script khác.
 * Thêm 1 case mới ⇒ thêm ở đây + `tests/cockpit-c-formulas-mask.test.mjs` §5.
 *
 * @param {unknown} input
 * @returns {string | null}
 */
export function normalizeDomain(input) {
  if (typeof input !== 'string') return null;
  // K7e (D113c) — strip directional isolate chars (U+2066 LRI, U+2069 PDI).
  // Sheets copy link chèn 2 ký tự vô hình quanh URL; không strip ⇒ regex scheme
  // không match ⇒ lộ scheme vào tên domain.
  let s = input.replace(/[⁦⁩]/g, '').trim().toLowerCase();
  if (!s) return null;
  // Strip protocol scheme (http://, https://, ftp://, ...)
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  // Strip credentials (user:pass@ or user@) before host
  s = s.replace(/^[^@/]*@/, '');
  // Cắt path/query/fragment — chỉ giữ host[:port]
  s = s.split(/[/?#]/)[0];
  // Cắt port
  s = s.split(':')[0];
  // Strip leading www. (đúng 1 lần — không lặp cho www.www.)
  if (s.startsWith('www.')) s = s.slice(4);
  return s || null;
}
