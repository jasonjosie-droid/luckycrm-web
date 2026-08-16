// K7d · TẠO DỰ ÁN (2026-08-17 · D112 · D105 · D99)
// Luật mã dự án — hàm THUẦN, không I/O, test hành vi trên `.mjs` thật (luật 8d).
//
// Nguồn luật: Apps Script CK Team đang chạy (`projectCodeStatus_`,
// `suggestProjectCode_`, `baseCode_` · D105).
//
// LUẬT (D99 vế 2 — thêm mã là NHẬP DỮ LIỆU, không sửa code):
//   - Regex `^[A-Z]{3}$` — ĐÚNG 3 chữ hoa. Danh sách ĐÓNG (RegEx), KHÔNG phải
//     danh sách MỞ ⇒ không dính E12 (hard-code danh sách mở).
//   - Không trùng mã đã có trong workspace.
//   - "Cướp họ" — mã CON là `ABC1`·`ABC2`… cùng gốc `ABC`. Lấy `ABC` khi `ABC2`
//     đã tồn tại là CƯỚP GỐC ⇒ từ chối.
//
// Vì sao `.mjs` sidecar (luật 8d): route + guard test hành vi cùng import
// MỘT NGUỒN, không mirror. Đặt tên `project-code-rules` (KHÔNG phải
// `project-code`) vì `src/lib/offers/project-code.ts` (N1a dead helper · 0
// caller · 12/08) đã chiếm tên gốc — nếu đặt trùng vỡ luật 8e (`.mjs` +
// `.d.mts` trùng tên gốc với `.ts` cùng thư mục = vỡ lúc chạy).
//
// K7d KHÔNG DỰNG FORM THỨ HAI (LUẬT MẸ · D112): `/new` là cửa tạo tối
// thiểu (domain · tên · mã), tạo xong redirect `/affiliate-offers/<id>?tab=profile`
// để nhập tiếp bằng chính ProfileForm của K7b.

const CODE_RE = /^[A-Z]{3}$/;

/**
 * Trích 3 ký tự GỐC của một mã (bỏ hậu tố số nếu có).
 * `ABC` → 'ABC' · `ABC1` → 'ABC' · `ABC12` → 'ABC' · `AB` → '' (không đủ 3)
 * `AB1C` → '' (số ở giữa · không phải mã con)
 *
 * @param {string} code
 * @returns {string}
 */
export function familyOf(code) {
  if (typeof code !== 'string') return '';
  const m = /^([A-Z]{3})(\d*)$/.exec(code);
  return m ? m[1] : '';
}

/** @typedef {{ ok: true } | { ok: false, reason: 'format' } | { ok: false, reason: 'duplicate' | 'family_hijack', conflict: string }} ProjectCodeValidation */

/**
 * Kiểm mã dự án có hợp lệ trong ngữ cảnh workspace không.
 *
 * @param {unknown} rawCode — chuỗi người dùng gõ (chưa uppercase; hàm sẽ trim + upper)
 * @param {{ existingCodes?: readonly string[] }} ctx
 *   existingCodes — mọi projectCode đã có trong workspace (kể cả mã con
 *   ABC1/ABC2 · dùng để tính "họ"). Caller lo lọc null trước khi truyền vào.
 * @returns {ProjectCodeValidation}
 *   reason:
 *     - 'format' — không khớp `^[A-Z]{3}$`
 *     - 'duplicate' — mã trùng y hệt một dự án đã có
 *     - 'family_hijack' — 3 chữ gốc trùng với họ dự án khác (mã con đã tồn tại)
 *   conflict — khi trả duplicate/family_hijack, chỉ ra mã đang xung đột.
 */
export function validateProjectCode(rawCode, ctx) {
  const existing = (ctx && Array.isArray(ctx.existingCodes)) ? ctx.existingCodes : [];
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  if (!CODE_RE.test(code)) {
    return { ok: false, reason: 'format' };
  }
  // Duplicate y hệt (trên tập uppercase để so nhất quán)
  for (const other of existing) {
    if (typeof other !== 'string') continue;
    if (other.toUpperCase() === code) {
      return { ok: false, reason: 'duplicate', conflict: other };
    }
  }
  // Cướp họ — user gõ `ABC` nhưng đã có `ABC2` (mã con họ ABC)
  for (const other of existing) {
    if (typeof other !== 'string') continue;
    const otherUp = other.toUpperCase();
    const otherFam = familyOf(otherUp);
    if (otherFam === code && otherUp !== code) {
      return { ok: false, reason: 'family_hijack', conflict: other };
    }
  }
  return { ok: true };
}

/**
 * Sinh ứng viên mã dự án 3 chữ hoa từ tên/domain, bỏ ứng viên không hợp lệ
 * (format/duplicate/family_hijack), trả cái ĐẦU TIÊN hợp lệ.
 * Hết ứng viên ⇒ trả '' (KHÔNG bịa · D99 vế 3 — cấm hạt mù nếu không có).
 *
 * Chiến lược ứng viên (khớp tinh thần bản Apps Script D105):
 *   1. `foo-bar-baz` (≥3 từ) → ghép 3 chữ đầu mỗi từ (FBB).
 *   2. `foo-bar` (2 từ) → 3 permutation (FBA · FBR · FOB).
 *   3. Sliding window 3 chữ liên tiếp trên chuỗi letters gộp (ARC · RCA · CAD · ADS).
 *
 * @param {unknown} rawSource — domain hoặc tên (chưa normalize)
 * @param {{ existingCodes?: readonly string[] }} ctx
 * @returns {string} — mã hợp lệ đầu tiên hoặc ''
 */
export function suggestNextProjectCode(rawSource, ctx) {
  const source = typeof rawSource === 'string' ? rawSource.trim().toLowerCase() : '';
  if (!source) return '';
  // Bỏ TLD: chỉ lấy phần trước dấu chấm đầu
  const base = source.split('.')[0] || '';
  if (!base) return '';
  const cands = generateCandidates(base);
  for (const c of cands) {
    const v = validateProjectCode(c, ctx);
    if (v.ok) return c;
  }
  return '';
}

/**
 * @param {string} base — đã lowercase, không TLD
 * @returns {string[]} — ứng viên 3 chữ hoa (dedup, giữ thứ tự sinh)
 */
function generateCandidates(base) {
  const seen = new Set();
  const out = [];
  const push = (s) => {
    if (typeof s !== 'string' || !CODE_RE.test(s) || seen.has(s)) return;
    seen.add(s);
    out.push(s);
  };
  const words = base.split(/[-_]+/).filter((w) => /^[a-z]+$/.test(w));
  if (words.length >= 3) {
    push(words.slice(0, 3).map((w) => w[0]).join('').toUpperCase());
  }
  if (words.length === 2) {
    const [a, b] = words;
    // 3 permutation ổn định
    if (a[0] && b[0] && b[1]) push((a[0] + b[0] + b[1]).toUpperCase()); // f-b-a: everBee → EBE? no. big-commerce → BCO
    if (a[0] && b[0] && b[b.length - 1]) push((a[0] + b[0] + b[b.length - 1]).toUpperCase());
    if (a[0] && a[1] && b[0]) push((a[0] + a[1] + b[0]).toUpperCase());
  }
  // Sliding window 3-chữ liên tiếp trên letters gộp
  const letters = base.replace(/[^a-z]/g, '');
  for (let i = 0; i + 3 <= letters.length; i++) {
    push(letters.slice(i, i + 3).toUpperCase());
  }
  return out;
}
