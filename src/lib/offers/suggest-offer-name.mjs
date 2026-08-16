// K7e · GỢI Ý TÊN DỰ ÁN (2026-08-17 · D113c · D113d · E12b · E14)
//
// Hàm THUẦN — không I/O. Test hành vi trên `.mjs` thật (luật 8d).
//
// Công thức Jason chốt (D113c):
//   strip U+2066/U+2069 → lower + trim → bỏ `^https?://` → cắt `[/?#].*$`
//   → tách theo `.` → 1 nhãn ⇒ lấy cả · ≥2 nhãn ⇒ lấy nhãn ĐẦU (trừ khi
//   nhãn đầu ∈ SKIP_PREFIXES ⇒ lấy nhãn thứ 2) → `-` thành khoảng trắng
//   → Viết Hoa Đầu Từ.
//
// 16 prefix ĐỂ CỨNG (D113c · Jason chốt):
//   Đây là *mẹo gợi ý tên*, KHÔNG phải danh mục nghiệp vụ.
//   ⇒ KHÔNG nạp Taxonomy · KHÔNG dính E12 (hard-code danh sách MỞ) vì đây là
//     danh sách ĐÓNG có lý do riêng ghi trực tiếp cùng dữ liệu.
//   ⇒ CẤM chép sang file khác — guard (b) K7e kiểm 1 nơi duy nhất.
//   ⇒ Gợi ý sai thì user gõ đè, hậu quả = 0 (D113d "không cản trở").
//
// Cờ dirty (D113d — ràng buộc CỐT LÕI):
//   *"miễn sao khi tôi tự bấm lại không bị cản trở"*
//   Tên đã người dùng sửa ⇒ đổi domain KHÔNG được ghi đè. Đây là ca hỏng
//   kinh điển của loại tính năng này. `applyDomainBlur({ nameDirty: true })`
//   TRẢ VỀ tên cũ nguyên vẹn — reducer thuần, test hành vi được.

import { normalizeDomain } from '../domain-normalize.mjs';

/**
 * 16 prefix ĐỂ CỨNG — Jason chốt D113c 17/08.
 * Nhãn đầu của domain nếu ∈ danh sách này ⇒ nhảy sang nhãn thứ 2.
 * VD: `shop.everbee.io` → `everbee` · `us.keychron.com` → `keychron`.
 *
 * @type {readonly string[]}
 */
export const SUGGEST_SKIP_PREFIXES = Object.freeze([
  'www', 'shop', 'store', 'try', 'app', 'start', 'get',
  'us', 'uk', 'eu', 'es', 'de', 'ca', 'au', 'kr', 'mx',
]);

// Directional isolate: U+2066 (LRI) + U+2069 (PDI) — Sheets copy URL chèn
// 2 ký tự vô hình quanh link. Không strip ⇒ nhãn đầu vẫn có ký tự ⇒ SKIP
// không match ⇒ trả tên bẩn.
const DIRECTIONAL_ISOLATE_RE = /[⁦⁩]/g;

/**
 * Gợi ý tên dự án từ input (domain / URL / free-text sau khi user dán).
 * Return null nếu không rút ra được nhãn tên hợp lệ.
 *
 * @param {unknown} rawInput
 * @returns {string | null}
 */
export function suggestOfferName(rawInput) {
  if (typeof rawInput !== 'string') return null;
  let s = rawInput.replace(DIRECTIONAL_ISOLATE_RE, '').trim().toLowerCase();
  if (!s) return null;
  // Bỏ scheme http/https (chỉ 2 scheme thực tế người dùng dán — không dùng
  // regex chung như normalizeDomain vì hàm này CÓ THỂ nhận free-text tên).
  s = s.replace(/^https?:\/\//, '');
  // Cắt path/query/fragment
  s = s.split(/[/?#]/)[0];
  if (!s) return null;
  // Tách theo `.`
  const parts = s.split('.');
  let label;
  if (parts.length === 1) {
    label = parts[0];
  } else {
    const first = parts[0];
    if (SUGGEST_SKIP_PREFIXES.includes(first) && parts.length >= 2 && parts[1]) {
      label = parts[1];
    } else {
      label = first;
    }
  }
  if (!label) return null;
  // Thay `-` bằng khoảng trắng, Viết Hoa Đầu Từ.
  const words = label.replace(/-/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

/**
 * Reducer thuần cho hành động "rời ô domain" (onBlur).
 *   - Trim domain qua `normalizeDomain` (chia sẻ SỐ NGUỒN với server · CẤM
 *     tự viết hàm normalize thứ hai · RULE-3).
 *   - Nếu `nameDirty === true` (người dùng đã sửa tên) ⇒ GIỮ NGUYÊN tên
 *     hiện tại (D113d — không cản trở người dùng).
 *   - Nếu `nameDirty === false` và domain trim ra khác rỗng ⇒ gợi ý tên.
 *     Gợi ý không rút ra được ⇒ giữ tên hiện tại (không ghi đè bằng null).
 *
 * @param {{ currentName: string, nameDirty: boolean, newDomain: unknown }} state
 * @returns {{ domain: string, name: string }}
 */
export function applyDomainBlur({ currentName, nameDirty, newDomain }) {
  const trimmed = normalizeDomain(newDomain) ?? (typeof newDomain === 'string' ? newDomain : '');
  const safeName = typeof currentName === 'string' ? currentName : '';
  if (nameDirty || !trimmed) {
    return { domain: trimmed, name: safeName };
  }
  const suggested = suggestOfferName(trimmed);
  return { domain: trimmed, name: suggested ?? safeName };
}
