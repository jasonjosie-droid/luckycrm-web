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

// ─── K3a-v2-FIX-2 · V-F2-4 · D92a · Sàn quyền ghi quỹ khai MỘT chỗ ─────
//
// Trước FIX-2: page `/treasury/fund` gác LEADER (page.tsx), nhưng 2 route ghi tiền
// `POST /api/treasury/fund` + `POST /api/treasury/topup` chỉ gác MEMBER — nhân viên
// không mở được trang vẫn ghi được dòng tiền. Nặng vì `rateOfMonth` suy giá vốn
// TỪ CHÍNH BẢNG ĐỢT NẠP. Jason chốt D92a (15/08): sàn quyền ghi quỹ = LEADER.
//
// Khai NGUỒN Ở ĐÂY (một chỗ duy nhất — CẤM gõ 'LEADER' vào từng route).
// Cùng khuôn Currency (D89) / Taxonomy (D90): gọi TÊN VIỆC trước, đổi NGUỒN sau.
// K6 sẽ đổi nguồn của tên này từ HẰNG sang bảng `Permission` (M11) — call-site
// KHÔNG phải sửa lần hai. Chỉ 1 module này (rbac-gate.ts) đổi.
//
// Route ghi quỹ dùng như sau:
//   import { requireTreasuryWrite } from '@/lib/rbac-gate';
//   const gate = await requireTreasuryWrite(session);
//   if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: 403 });

const TREASURY_WRITE_MIN: Role = 'LEADER';   // D92a — K6 sẽ đổi nguồn sang Permission table

export async function requireTreasuryWrite(
  session: Session,
): Promise<{ allowed: true } | { allowed: false; error: string }> {
  const { allowed } = await evaluateWsRole(session, TREASURY_WRITE_MIN);
  if (!allowed) return { allowed: false, error: `${TREASURY_WRITE_MIN}+ required to write treasury (D92a)` };
  return { allowed: true };
}
