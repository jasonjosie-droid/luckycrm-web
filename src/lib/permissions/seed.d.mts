// §HF-GRANT-MODEL · V3 · TYPES cho `seed.mjs` — hàm THUẦN suy tập permKey
// seed theo vai (D183·D184·D175b).
//
// Sidecar `.d.mts` cho `.mjs` thuần (luật 8d/8e): giữ TS type mà không kéo
// prisma/auth vào bundle client.
//
// Signature `MemberRole | string` (không union hẹp) — vì `Membership.role`
// là `String` trong Prisma, coerce về `MemberRole` bên trong (khuôn
// `redact.d.mts` line 29). Bậc lạ ⇒ rỗng (fail-safe · V1b hỏng-đóng).

/** Bậc vai 3 mức (K11 · role-rank.mjs). SYSTEM là TRẠNG THÁI, không phải vai. */
export type MemberRole = 'STAFF' | 'LEADER' | 'FOUNDER';

/**
 * Suy danh sách permKey cần seed cho một vai — HÀM THUẦN, 0 I/O.
 *
 * Nguồn: `roleDefaults` (`ROLE_DEFAULT_GRANTS` ở `defaults.ts` — nay là BẢNG
 * SEED, không phải sàn cứng runtime) + `permKeys` (registry — nguồn duy nhất
 * của tập khoá). Bậc lạ ⇒ rỗng (fail-safe).
 *
 * @param role Bậc vai — chấp `string` để coerce từ `Membership.role`.
 * @param roleDefaults `ROLE_DEFAULT_GRANTS` — 3 key STAFF/LEADER/FOUNDER.
 * @param permKeys `PERMISSIONS_ALL` registry — filter khoá lạ.
 * @returns Mảng permKey (readonly). Vai lạ ⇒ rỗng.
 */
export function seedPermissionsForRole(
  role: MemberRole | string,
  roleDefaults: Readonly<Record<MemberRole, readonly string[]>>,
  permKeys: readonly string[],
): readonly string[];
