// §HF-DELEG-LADDER · V1 · TYPES cho `delegation.mjs` — hàm thuần thang uỷ quyền
// (D180 · D179/L36 · §3.3 · D175b).
//
// Bối cảnh: `POST /api/permissions` và `DELETE /api/permissions` ở β1 chỉ kiểm
// caller có `permKey` (delegation THEO QUYỀN), KHÔNG kiểm target ở bậc nào
// (delegation THEO BẬC). D180 đo tại `9620e69`: LEADER cấp cho LEADER
// (ngang) và LEADER cấp/thu cho FOUNDER (ngược) đều lọt. Hotfix đóng
// bằng hàm THUẦN tại đây — khuôn `redact.mjs`/`role-rank.mjs`.
//
// RÀNG BUỘC (luật 8d · 8e):
//   - `.mjs` + `.d.mts` sidecar ⇒ CẤM có `delegation.ts` cùng thư mục.
//   - CẤM import prisma/auth/next/db · client-safe tuyệt đối.
//   - Chỉ dùng `role-rank.mjs` (K11 · nguồn thang bậc).
//
// LUẬT KHAI BẰNG DỮ LIỆU (D175b — không rải `if`):
//   caller chỉ chạm được người có bậc THẤP HƠN HẲN mình. `ROLE_RANK` khai:
//     SYSTEM=9 · FOUNDER=5 · LEADER=3 · STAFF=1
//   ⇒ so-sánh strict `caller > target` cho:
//     SYSTEM → mọi bậc (9 > 5,3,1)   · D75 tự nhiên
//     FOUNDER → LEADER, STAFF (5 > 3,1)
//     LEADER → STAFF (3 > 1)
//     STAFF → ∅ (1 > không bậc nào)
//     LEADER → LEADER (3 > 3 false) · FOUNDER → FOUNDER (5 > 5 false) ⇒ tự cấp/ngang bị chối tự nhiên
//     LEADER → FOUNDER (3 > 5 false) ⇒ ngược lên bị chối
//
// BẤT ĐỐI XỨNG CHỮ KÝ — CÓ CHỦ ĐÍCH (D181):
//   caller nhận `MemberRole | 'SYSTEM'` — vì SYSTEM là TRẠNG THÁI nâng quyền
//   tạm (D68), KHÔNG lưu ở `Membership.role` (D45·D93). Caller có thể là
//   SYSTEM khi `session.isElevated === true` (D75).
//   target chỉ nhận `MemberRole` — vì target luôn là một hàng `Membership`
//   thật (`Membership.role` chỉ chứa STAFF/LEADER/FOUNDER sau K11).
//
// Bậc lạ hoặc thiếu ở caller HOẶC target ⇒ TỪ CHỐI (fail-safe · khuôn
// `role-rank.mjs` V1b). Ca `undefined`/`null`/`'MANAGER'` gõ nhầm sẽ ra
// 403 nhìn thấy được, không phải lỗ mở âm thầm.

/** Bậc vai 3 mức (K11 · role-rank.mjs). SYSTEM là trạng thái, không phải bậc. */
export type MemberRole = 'STAFF' | 'LEADER' | 'FOUNDER';

/** Caller có thể là SYSTEM (trạng thái nâng quyền tạm · D68). */
export type CallerRole = MemberRole | 'SYSTEM';

/**
 * Có được cấp/thu quyền cho `target` không?
 *
 * Luật: caller chỉ chạm được người có bậc **THẤP HƠN HẲN** mình.
 * SYSTEM rơi ra tự nhiên do `ROLE_RANK.SYSTEM = 9` > mọi bậc khác (D75).
 * Bậc lạ/thiếu ở caller **hoặc** target ⇒ `false` (fail-safe).
 *
 * @param caller Bậc của người CẤP/THU (session.isElevated ⇒ 'SYSTEM').
 * @param target Bậc của người NHẬN — đọc từ `Membership.role`.
 * @returns `true` khi caller được phép cấp/thu quyền cho target.
 */
export function canDelegateToRole(caller: CallerRole | string, target: MemberRole | string): boolean;
