// K1 · RBAC-SURFACE (2026-08-14) — helper gate page-level dùng chung.
//
// Trả về ĐỦ cho cả 2 nhu cầu của trang: gate (`allowed`) + log role thật cho
// `recordRoleEscalation` (`wsRole`). Đóng RULE-3 [[feedback_second_copy_always_drifts]]:
// biểu thức `session.isSystem || (!!wsRole && hasAtLeast(wsRole, min))` từng bị
// khai inline ở `employees/leaderboard/page.tsx` (N3) — nếu K1 chép sang 2 trang
// mới (`/revenue-expense` + `/treasury/fund`) thì thành 3 bản, bản thứ hai bao giờ
// cũng drift. Cook 2 trang mới + refactor leaderboard cùng import chỗ này.
//
// KHÔNG đặt cạnh `hasWsRole` (auth.ts) vì hasWsRole trả boolean — mất wsRole cần
// cho log. Cũng KHÔNG đặt trong `src/lib/access.ts` (GỐC RỄ CẤM K1).

import type { Session } from './auth';
import { getEffectiveRole, hasAtLeast, type Role } from './auth';

export async function evaluateWsRole(
  session: Session,
  min: Role,
): Promise<{ allowed: boolean; wsRole: string | null }> {
  const { wsRole } = await getEffectiveRole(session);
  const allowed = session.isSystem || (!!wsRole && hasAtLeast(wsRole, min));
  return { allowed, wsRole };
}
