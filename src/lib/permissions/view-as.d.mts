// §K6-β2b-1 · V1 · TYPES cho `view-as.mjs` — hàm thuần "chỉ HẠ, không NÂNG"
// (D186 · §2.3 luật ÂM tối thượng · D175b).
//
// Bối cảnh (D186 · 22/08):
//   Demo R2 có 3 nút `as SYSTEM / as FOUNDER / as LEADER`. Sau K6-β2a, server
//   đã cắt DÒNG (D75) và Ô (D62) theo caller thật ⇒ client không thể tự thấy
//   nhiều hơn bằng cách bấm nút. `viewAs` phải lên SERVER, server tính redact
//   theo góc đó.
//
//   🟥 Lỗ leo thang nếu làm ẩu: nhận `viewAs` từ client rồi dùng thẳng ⇒
//   LEADER gửi `viewAs=SYSTEM` là thấy tất cả. §2.3: caller khai TƯ CÁCH,
//   máy chủ phân giải DANH TÍNH từ phiên. `viewAs` = tham số caller-supplied
//   ⇒ PHẢI kẹp trần bằng danh tính từ phiên.
//
// BẤT BIẾN TRUNG TÂM (D186):
//   Góc nhìn hiệu dụng LUÔN ≤ vai thật của caller. Yêu cầu NÂNG ⇒ RƠI VỀ
//   vai thật (fail-safe HẠ, không 403 — nút UI hỏng không nên chặn cả trang).
//   Yêu cầu RỖNG / bậc LẠ ⇒ trả vai thật.
//
// RÀNG BUỘC (luật 8d · 8e):
//   - `.mjs` + `.d.mts` sidecar ⇒ CẤM có `view-as.ts` cùng thư mục.
//   - CẤM import prisma/auth/next/db — thuần tuyệt đối, client-safe.
//   - Suy bậc từ `ROLE_RANK` (K11 · role-rank.mjs) — CẤM gõ cứng bảng so sánh.

/** 4 bậc — 3 vai lưu ở Membership.role + SYSTEM (trạng thái nâng quyền tạm D68). */
export type Role = 'STAFF' | 'LEADER' | 'FOUNDER' | 'SYSTEM';

/**
 * Phân giải góc nhìn hiệu dụng — CHỈ HẠ, không NÂNG (D186).
 *
 * @param callerReal Vai THẬT của caller (đến từ SERVER: `session.isSystem ? 'SYSTEM' : wsRole`).
 *                   CẤM caller-supplied (§2.3 luật ÂM tối thượng).
 * @param viewAs Tư cách caller MONG MUỐN xem — thường từ query param `?viewAs=`.
 *                Có thể là `null`/`undefined`/chuỗi rỗng/bậc lạ ⇒ fail-safe HẠ.
 * @returns Vai hiệu dụng để truyền vào `redact` — bảo đảm ≤ `callerReal` (theo `ROLE_RANK`).
 *
 * Bảng ca (sàn 8 ca của `tests/kt-k6b2b1-view-as.test.mjs`):
 *   SYSTEM   xin FOUNDER/LEADER/STAFF        ⇒ HẠ về mức xin (D75 tự nhiên)
 *   LEADER   xin SYSTEM/FOUNDER              ⇒ RƠI về LEADER (nâng ⇒ chặn)
 *   FOUNDER  xin LEADER                       ⇒ HẠ về LEADER
 *   FOUNDER  xin SYSTEM                       ⇒ RƠI về FOUNDER
 *   Xin đúng vai mình                         ⇒ no-op (rank bằng nhau, không nâng)
 *   Rỗng/undefined/null/bậc lạ                ⇒ RƠI về vai thật
 *   STAFF    xin bất kỳ                       ⇒ RƠI về STAFF (không có mức thấp hơn)
 */
export function resolveViewAs(
  callerReal: Role,
  viewAs: string | null | undefined,
): Role;
