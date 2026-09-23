// K13 · V1 (D121a) — thang mời SUY TỪ VAI, KHÔNG tra bảng cấp.
// Nguồn thuần: 0 node:*, 0 prisma, 0 next/*. Server + client + test dùng chung 1 file này.
// Luật 8e: KHÔNG có invite-ladder.ts cùng thư mục (đã có src/lib/invite.ts giữ chỗ).
// RULE-3: mọi cửa mời phải import từ đây, cấm tự so chuỗi vai.
//
// Bảng thang (D121):
//   FOUNDER → mời/gán FOUNDER · LEADER · STAFF
//   LEADER  → mời/gán LEADER · STAFF (KHÔNG mời FOUNDER)
//   STAFF   → không mời ai
//
// isElevated bypass ở tầng cửa (route/UI), không ở helper — helper chỉ so bậc "người dùng thật".
// Rank số dùng lại từ role-rank.mjs (K11) để KHÔNG lệch thang.

import { ROLE_RANK } from './role-rank.mjs';

export const INVITE_LADDER_ROLES = ['FOUNDER', 'LEADER', 'STAFF'];

// Ngưỡng bậc thấp nhất được phép MỜI. STAFF (rank 1) không mời (< LEADER = 3).
const MIN_INVITER_RANK = ROLE_RANK.LEADER;

export function canInviteRole(inviterRole, targetRole) {
  const ir = ROLE_RANK[inviterRole];
  const tr = ROLE_RANK[targetRole];
  if (typeof ir !== 'number' || typeof tr !== 'number') return false;
  if (!INVITE_LADDER_ROLES.includes(targetRole)) return false;
  if (ir < MIN_INVITER_RANK) return false;
  return ir >= tr;
}

// Danh sách bậc UI cho phép người này mời — dùng để lọc <option>.
// STAFF trả [] ⇒ UI ẩn khu vực mời (V6).
export function allowedInviteTargets(inviterRole) {
  return INVITE_LADDER_ROLES.filter((r) => canInviteRole(inviterRole, r));
}
