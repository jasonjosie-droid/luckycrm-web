// §K4b-ACTPLAN · D295 (v iii) + D226 (2026-08-29 · Wave 3 M4)
//
// 🟥 NHÀ CHUNG SERVER-ONLY (ARCH §5 · D275 hai cửa): plan-count helper
// đọc `prisma.task.count` với scope workspace qua `visibleEmployeesFilter`.
// Client component chỉ import KIỂU (`PlanCounts`) — không import module này.
//
// Đường THỪA KẾ (ARCH §7):
//   IMPORT      : `import { getPlanCountsByDomain } from '@/lib/tasks/plan-counts'`
//   KHAI DANH TÍNH: `getPlanCountsByDomain(session, domain)` — session từ
//                   `requireSession()`; `domain: string` (open per Lối α).
//   NHẬN LẠI   : `Promise<PlanCounts>` = `{ todo, inProgress, done }`.
//   BỊ TỪ CHỐI : không có phiên ⇒ upstream `requireSession()` throw 401;
//                phiên hợp lệ nhưng không thấy Task nào (STAFF chỉ thấy task
//                của mình + Task chưa có workspaceId column · scope qua
//                `assignedEmployee.workspace`) ⇒ trả `{0, 0, 0}` empty-state.
//
// D226: hàm này CHỈ TRẢ SỐ ĐẾM — không phải cửa quyền. Embed site tự gác
// permission cho miền của nó (VD /spy-hub tự gác spy-hub view perm trước
// khi render `<DomainPlanChip domain="spy-hub" />`).
//
// D211 · RULE-4: `.count()` không cần orderBy (deterministic by nature),
// không cần `takeWithWarn` (count không có trần rows).
//
// P2.b.3 nhắc: Task chưa có `workspaceId` column trực tiếp (defer P2.c).
// Scope qua `assignedEmployee.workspace` — same pattern GET api/tasks/route.ts:22-27
// (audit-wave-1 F-03 hardened).

import 'server-only';
import { prisma } from '@/lib/db';
import { hasWsRole, type Session } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';

export type PlanCounts = { todo: number; inProgress: number; done: number };

const EMPTY: PlanCounts = { todo: 0, inProgress: 0, done: 0 };

export async function getPlanCountsByDomain(
  session: Session,
  domain: string,
): Promise<PlanCounts> {
  if (!domain) return EMPTY;

  // Mirror api/tasks/route.ts:22-27 LEADER-vs-member scope shape.
  const isMgr = await hasWsRole(session, 'LEADER');
  const empFilter = await visibleEmployeesFilter(session);
  const workspaceTaskFilter = { assignedEmployee: empFilter };
  const roleScope = isMgr
    ? workspaceTaskFilter
    : { AND: [workspaceTaskFilter, { assignedEmployeeId: (await getActiveEmployeeId(session)) ?? -1 }] };

  const baseWhere = { AND: [roleScope, { relatedDomain: domain }] };

  const [todo, inProgress, done] = await Promise.all([
    prisma.task.count({ where: { AND: [baseWhere, { status: 'TODO' }] } }),
    prisma.task.count({ where: { AND: [baseWhere, { status: 'IN_PROGRESS' }] } }),
    prisma.task.count({ where: { AND: [baseWhere, { status: 'DONE' }] } }),
  ]);
  return { todo, inProgress, done };
}
