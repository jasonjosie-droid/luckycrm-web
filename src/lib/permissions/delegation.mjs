// §HF-DELEG-LADDER · V1 · Hàm thuần THANG UỶ QUYỀN theo bậc (D180 · D179/L36
// · §3.3 · D175b). Đóng lỗ POST/DELETE ở route api/permissions không kiểm
// bậc của target — đo tại `9620e69`, hai ca khai thác:
//   1. LEADER cấp cho LEADER (ngang)     — trái L36 · §3.3
//   2. LEADER cấp/thu cho FOUNDER (ngược) — phá D75
//
// Xem `delegation.d.mts` cho ràng buộc, chữ ký, và bảng thang.
//
// Không import prisma/auth/next (khuôn `redact.mjs`/`role-rank.mjs`), chỉ
// dùng `ROLE_RANK` từ `role-rank.mjs` — thang bậc đã khai sẵn ở K11:
//   SYSTEM=9 · FOUNDER=5 · LEADER=3 · STAFF=1
//
// Luật rút gọn: `ROLE_RANK[caller] > ROLE_RANK[target]`. Bậc lạ/thiếu ⇒
// `typeof … !== 'number'` ⇒ `false` (fail-safe — khuôn `hasAtLeastRank` V1b).

import { ROLE_RANK } from '../role-rank.mjs';

/**
 * @param {import('./delegation.d.mts').CallerRole | string} caller
 * @param {import('./delegation.d.mts').MemberRole | string} target
 * @returns {boolean}
 */
export function canDelegateToRole(caller, target) {
  const c = ROLE_RANK[caller];
  const t = ROLE_RANK[target];
  if (typeof c !== 'number' || typeof t !== 'number') return false;
  return c > t;
}
