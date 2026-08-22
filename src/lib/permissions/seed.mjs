// §HF-GRANT-MODEL · V3 · Hàm THUẦN suy tập permKey seed theo vai (D183·D184·D175b).
//
// Bối cảnh (D183·D184): trước khối này, `computeEffectivePermissions` merge
// `ROLE_DEFAULT_GRANTS[vai] ∪ Permission-rows` (phép hợp) — hệ quả đo được:
// FOUNDER_DEFAULTS = 21 quyền ⇒ Mastermind "bỏ tick" trong PC v2 KHÔNG có
// tác dụng, mâu thuẫn D75. D183 chốt: đổi mặc-định-theo-vai từ SÀN CỨNG
// RUNTIME → BỘ SEED KHI TẠO NGƯỜI. Quyền hiệu dụng = CHỈ hàng `Permission`.
//
// File này KHÔNG chạm DB. Dữ liệu (`roleDefaults` + `permKeys`) nhận qua
// tham số — cùng khuôn `redact.mjs` V1 (RedactInput). Lý do:
//   (a) test.mjs không transform .ts ⇒ import defaults.ts từ .mjs không
//       resolve được (luật 8d/8e: giữ 1 nguồn, không dựng file `.mjs` mirror
//       của .ts cùng dir · sẽ drift theo LUẬT MẸ)
//   (b) hàm thuần nhận DỮ LIỆU ⇒ test hành vi tự cung cấp bộ mẫu tối thiểu,
//       không phụ thuộc thay đổi defaults.ts (kiểm hành vi, không kiểm data)
//   (c) tầng gọi (route.ts + script) import trực tiếp `ROLE_DEFAULT_GRANTS`
//       + `PERMISSIONS_ALL` rồi truyền vào — 1 nguồn sự thật per process
//
// RÀNG BUỘC (luật 8d · 8e):
//   - `.mjs` + `.d.mts` sidecar ⇒ CẤM có `seed.ts` cùng thư mục.
//   - CẤM import prisma/auth/next/db · client-safe tuyệt đối.
//
// Vai lạ ⇒ RỖNG (fail-safe · khuôn `role-rank.mjs` V1b hỏng-đóng).

/**
 * Suy danh sách permKey cần seed cho một vai — HÀM THUẦN, 0 I/O.
 *
 * @param {import('./seed.d.mts').MemberRole | string} role
 * @param {Readonly<Record<'STAFF'|'LEADER'|'FOUNDER', readonly string[]>>} roleDefaults
 * @param {readonly string[]} permKeys — registry là nguồn duy nhất của tập khoá
 * @returns {readonly string[]}
 */
export function seedPermissionsForRole(role, roleDefaults, permKeys) {
  // Vai lạ (SYSTEM · 'MANAGER' · '' · undefined · null) ⇒ rơi rỗng (fail-safe).
  // K6-β1 V3-P3a khoá `roleDefaults` chỉ có 3 key STAFF/LEADER/FOUNDER — vai
  // ngoài 3 bậc luôn tạt rỗng, bất kể defaults.ts đổi.
  if (!roleDefaults || !Object.prototype.hasOwnProperty.call(roleDefaults, role)) {
    return [];
  }
  const bucket = roleDefaults[/** @type {'STAFF'|'LEADER'|'FOUNDER'} */ (role)];
  if (!bucket) return [];

  // Lọc qua registry — bảo vệ tình huống ai đó thêm khoá lạ vào defaults.ts
  // mà quên khai trong registry (nguồn duy nhất của tập khoá · K6-α).
  const registrySet = new Set(permKeys);
  const out = [];
  for (const k of bucket) {
    if (registrySet.has(k)) out.push(k);
  }
  return out;
}
