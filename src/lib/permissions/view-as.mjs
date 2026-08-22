// §K6-β2b-1 · V1 · view-as sidecar — hàm thuần "chỉ HẠ, không NÂNG"
// (D186 · §2.3 luật ÂM tối thượng · D175b).
//
// Xem `view-as.d.mts` cho bối cảnh D186, bất biến trung tâm, và bảng 8 ca.
//
// LUẬT (khai bằng DỮ LIỆU · KHÔNG rải `if`):
//   Suy bậc từ ROLE_RANK (K11 · role-rank.mjs). Đối chiếu strict:
//     ROLE_RANK[viewAs] > ROLE_RANK[callerReal]  ⇒ NÂNG  ⇒ rơi về callerReal
//     ROLE_RANK[viewAs] ≤ ROLE_RANK[callerReal]  ⇒ HỢP LỆ ⇒ dùng viewAs
//   Bậc lạ / rỗng / thiếu ở viewAs (hoặc callerReal — không xảy ra ở runtime
//   nhưng fail-safe cover) ⇒ rơi về callerReal (khuôn `hasAtLeastRank` V1b).
//
// RÀNG BUỘC:
//   - 0 I/O (không prisma/auth/next/db) — client-safe tuyệt đối.
//   - Chỉ dùng `role-rank.mjs` (K11 · nguồn thang bậc duy nhất).
//   - Luật 8e: KHÔNG có view-as.ts cùng thư mục.

import { ROLE_RANK } from '../role-rank.mjs';

/**
 * @param {import('./view-as.d.mts').Role} callerReal
 * @param {string | null | undefined} viewAs
 * @returns {import('./view-as.d.mts').Role}
 */
export function resolveViewAs(callerReal, viewAs) {
  const callerRank = ROLE_RANK[callerReal];
  // Fail-safe callerReal lạ — không xảy ra ở runtime (route.ts kẹp union 4
  // bậc trước khi gọi) nhưng cover cho ca callsite mới copy khuôn sai type.
  if (typeof callerRank !== 'number') return callerReal;

  // Rỗng / null / undefined / không phải string ⇒ RƠI về vai thật.
  if (typeof viewAs !== 'string' || viewAs.length === 0) return callerReal;

  const viewAsRank = ROLE_RANK[viewAs];
  // Bậc lạ (MANAGER, ADMIN, OWNER, ...) ⇒ RƠI về vai thật (fail-safe HẠ).
  if (typeof viewAsRank !== 'number') return callerReal;

  // 🟥 BẤT BIẾN TRUNG TÂM D186: viewAs > callerReal ⇒ NÂNG ⇒ RƠI về callerReal.
  // (Không 403 — nút UI hỏng không nên chặn cả trang; fail-safe HẠ tự nhiên.)
  if (viewAsRank > callerRank) return callerReal;

  // ≤ callerReal ⇒ HỢP LỆ. Kể cả bằng nhau (no-op — xin đúng vai mình).
  // Cast an toàn: viewAs đã qua ROLE_RANK[] check ⇒ là một trong 4 khoá.
  return /** @type {import('./view-as.d.mts').Role} */ (viewAs);
}
