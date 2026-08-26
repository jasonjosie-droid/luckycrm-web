// D264 · Strip comments before any source-matching rule fires.
// Một thân dùng chung cho k14a/k14b/k14-classify-c (cấm chép ba bản).
//
// Bệnh: `src/lib/cron/job-registry.ts` mang 6 dòng comment nhắc `/api/cron/tick`;
// không dòng logic nào gõ endpoint. Luật `trai-luat` (lib gõ endpoint) khớp
// vào chữ không chạy ⇒ sinh verdict oan.
//
// Cơ chế: đọc file, xoá `//` line-comment + `/* … */` block-comment; GIỮ
// NGUYÊN số dòng (block-comment thay bằng newline tương ứng) để evidence
// resolver trỏ đúng line trong file gốc.
//
// KHÔNG strip trong string literal (`"…"` `'…'` `` `…` ``). Chuỗi giữ nguyên
// là mấu chốt: `fetch("/api/foo")` là mã thật ⇒ verdict phải bắn.
//
// Regex literal (`/foo/`) KHÔNG được xử — hiếm dùng đường dẫn URL trong
// regex ở nguồn LKCRM/LPP hiện tại; nếu cần, mở rộng khi có ca thật.

/**
 * Strip line + block comments from source, preserve newlines so line numbers
 * remain stable for downstream evidence resolvers.
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  const n = source.length;
  let out = '';
  let i = 0;
  let state = 'code'; // 'code' | 'line' | 'block' | 'string'
  let quote = '';
  while (i < n) {
    const c = source[i];
    const nx = i + 1 < n ? source[i + 1] : '';
    if (state === 'code') {
      if (c === '/' && nx === '/') { state = 'line'; i += 2; continue; }
      if (c === '/' && nx === '*') { state = 'block'; i += 2; continue; }
      if (c === '"' || c === "'" || c === '`') { state = 'string'; quote = c; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
    if (state === 'line') {
      if (c === '\n') { state = 'code'; out += c; i += 1; continue; }
      i += 1; continue;
    }
    if (state === 'block') {
      if (c === '*' && nx === '/') { state = 'code'; i += 2; continue; }
      if (c === '\n') out += c; // giữ số dòng
      i += 1; continue;
    }
    if (state === 'string') {
      if (c === '\\') {
        out += c;
        if (i + 1 < n) out += source[i + 1];
        i += 2; continue;
      }
      if (c === quote) { state = 'code'; out += c; i += 1; continue; }
      out += c; i += 1; continue;
    }
  }
  return out;
}

/**
 * True nếu `needle` xuất hiện trong `source` sau khi strip comment.
 * Dùng ở luật khớp-nguồn để chặn verdict oan (D264 GUARD).
 * @param {string} source
 * @param {string} needle
 * @returns {boolean}
 */
export function needleInCode(source, needle) {
  if (!needle) return false;
  return stripComments(source).includes(needle);
}
