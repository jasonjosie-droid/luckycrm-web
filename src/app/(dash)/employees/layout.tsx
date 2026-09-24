// Analytics Hub · Phase C · Employees section layout.
// D25 · nested route TabBar wrapper (Employees | Tasks | Activity).
// R15/H14 · Does NOT touch existing /employees page.tsx content — this
// layout wraps ALL sub-routes under /employees, and delegates the tab
// content to the matching page.tsx.
//
// IA v2 · N3 FIX B2 (14/08) · Async server component để tính
// `canSeeLeaderboard` từ session, pass xuống TabBar để ẨN tab Leaderboard
// với STAFF (RBAC-1). Biểu thức HỆT leaderboard/page.tsx:31-33 —
// [[feedback_second_copy_always_drifts]] cấm 2 bản sao lệch nhau.
// CẤM gate bằng showMoney ([[feedback_role_borrowing_antipattern]]).

import { requireSession, getEffectiveRole, hasAtLeast, type Role } from '@/lib/auth';
import EmployeesTabBar from './_components/EmployeesTabBar';

export const dynamic = 'force-dynamic';

const LEADER_MIN: Role = 'LEADER';

export default async function EmployeesLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const { wsRole } = await getEffectiveRole(session);
  // D470 (HF-1): LEADER+ by REAL membership role — no isElevated override.
  const canSeeLeaderboard = !!wsRole && hasAtLeast(wsRole, LEADER_MIN);

  return (
    <div>
      <EmployeesTabBar canSeeLeaderboard={canSeeLeaderboard} />
      {children}
    </div>
  );
}
