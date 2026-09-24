// Mail Resource ACL helpers (2026-07-31 P2 → 2026-08-01 P2.7 cascade upward).
// - SYSTEM: see all.
// - Others: rows có assignment userId=self OR user in same dept OR dept=self.dept.
//   (Cascade upward: leader in same dept thấy staff assignment; founder thấy toàn dept.)
// - Import + Create: allowed cho MỌI role. Auto-assign creator (userId=self, role mapped).
// - Update/Delete: chỉ SYSTEM + FOUNDER (change management).
// K11 (V7): assignedRole là hệ NHÃN 4 giá trị (FOUNDER|LEADER|STAFF|DEPT) đồng bộ
// tên với thang bậc quyền, nhưng không phải bậc — DEPT giữ nguyên (chiều khác).
import { prisma } from '@/lib/db';
import { getEffectiveRole, hasAtLeast, type Session } from '@/lib/auth';
import { getActiveEmployeeId } from '@/lib/employee-context';
import type { Prisma } from '@prisma/client';

// P-R2 (2026-08-02): permission = system (isElevated) + effective workspace role
// (Membership.role of active ws), NOT global User.role. See decisions R-D1/R-D3.

export function isElevated(session: Session): boolean {
  return !!session.isElevated;
}

// Ai được delete/rename tài nguyên? FOUNDER of the active workspace (change management).
// D470 (HF-1): rank by REAL membership role — no isElevated override.
export async function canManageMailResources(session: Session): Promise<boolean> {
  const { wsRole } = await getEffectiveRole(session);
  return wsRole ? hasAtLeast(wsRole, 'FOUNDER') : false;
}

// Ai được import + create mới? MỌI role authenticated (Jason yêu cầu 2026-08-01).
export function canImportMailResources(_session: Session): boolean {
  return true;
}

// Map effective workspace role → MailResourceAssignment.assignedRole (auto-assign creator).
// K11 (V7): 3 nhãn assignment đồng bộ tên với thang bậc — FOUNDER/LEADER/STAFF.
// D470 (HF-1): the label follows the REAL membership role — no elevated stamp.
export async function creatorAssignedRole(session: Session): Promise<'FOUNDER' | 'LEADER' | 'STAFF'> {
  const { wsRole } = await getEffectiveRole(session);
  const r = wsRole ?? '';
  if (r === 'FOUNDER') return 'FOUNDER';
  if (r === 'LEADER') return 'LEADER';
  return 'STAFF';
}

// Trả về where clause để filter MailResource theo session.
// D464 (Block 2a): EVERY session — incl. elevated — scoped by its own
// assignment/department (no SYSTEM "return extra" = all-tenant bypass).
export async function buildMailResourceWhere(session: Session, extra: Prisma.MailResourceWhereInput = {}): Promise<Prisma.MailResourceWhereInput> {
  const empId = await getActiveEmployeeId(session);
  const emp = empId
    ? await prisma.employee.findUnique({
        where: { id: empId },
        select: { departmentId: true },
      })
    : null;
  const deptId = emp?.departmentId ?? null;

  // Cascade upward: nếu có deptId → include all user IDs trong cùng dept (Employee.user.id).
  let deptUserIds: number[] = [];
  if (deptId != null) {
    const deptEmps = await prisma.employee.findMany({
      where: { departmentId: deptId },
      select: { user: { select: { id: true } } },
    });
    deptUserIds = deptEmps.map((e) => e.user?.id).filter((v): v is number => typeof v === 'number');
  }
  const userIdOr = Array.from(new Set([session.sub, ...deptUserIds]));

  const assignmentOr: Prisma.MailResourceAssignmentWhereInput[] = [
    { userId: { in: userIdOr } },
  ];
  if (deptId != null) assignmentOr.push({ departmentId: deptId });

  return {
    ...extra,
    assignments: { some: { OR: assignmentOr } },
  };
}
