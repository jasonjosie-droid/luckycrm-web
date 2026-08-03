// Mail Resource ACL helpers (2026-07-31 P2 → 2026-08-01 P2.7 cascade upward).
// - SYSTEM: see all.
// - Others: rows có assignment userId=self OR user in same dept OR dept=self.dept.
//   (Cascade upward: leader in same dept thấy staff assignment; owner thấy toàn dept.)
// - Import + Create: allowed cho MỌI role. Auto-assign creator (userId=self, role mapped).
// - Update/Delete: chỉ SYSTEM + OWNER (change management).
import { prisma } from '@/lib/db';
import { getEffectiveRole, hasAtLeast, type Session } from '@/lib/auth';
import { getActiveEmployeeId } from '@/lib/employee-context';
import type { Prisma } from '@prisma/client';

// P-R2 (2026-08-02): permission = system (isSystem) + effective workspace role
// (Membership.role of active ws), NOT global User.role. See decisions R-D1/R-D3.

export function isSystem(session: Session): boolean {
  return !!session.isSystem;
}

// Ai được delete/rename tài nguyên? System super-user + FOUNDER (change management).
export async function canManageMailResources(session: Session): Promise<boolean> {
  if (session.isSystem) return true;
  const { wsRole } = await getEffectiveRole(session);
  return wsRole ? hasAtLeast(wsRole, 'FOUNDER') : false;
}

// Ai được import + create mới? MỌI role authenticated (Jason yêu cầu 2026-08-01).
export function canImportMailResources(_session: Session): boolean {
  return true;
}

// Map effective workspace role → MailResourceAssignment.assignedRole (auto-assign creator).
export async function creatorAssignedRole(session: Session): Promise<'OWNER' | 'LEADER' | 'STAFF'> {
  if (session.isSystem) return 'OWNER';
  const { wsRole } = await getEffectiveRole(session);
  const r = wsRole ?? '';
  if (r === 'FOUNDER' || r === 'OWNER') return 'OWNER';
  if (r === 'LEADER' || r === 'ADMIN' || r === 'MANAGER') return 'LEADER';
  return 'STAFF';  // MEMBER / unknown → STAFF
}

// Trả về where clause để filter MailResource theo session.
// SYSTEM: no filter. Others: cascade upward theo dept.
export async function buildMailResourceWhere(session: Session, extra: Prisma.MailResourceWhereInput = {}): Promise<Prisma.MailResourceWhereInput> {
  if (isSystem(session)) return extra;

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
