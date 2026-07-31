// Mail Resource ACL helpers (2026-07-31 P2 → 2026-08-01 P2.7 cascade upward).
// - MASTERMIND: see all.
// - Others: rows có assignment userId=self OR user in same dept OR dept=self.dept.
//   (Cascade upward: leader in same dept thấy staff assignment; owner thấy toàn dept.)
// - Import + Create: allowed cho MỌI role. Auto-assign creator (userId=self, role mapped).
// - Update/Delete: chỉ MASTERMIND + OWNER (change management).
import { prisma } from '@/lib/db';
import type { Session } from '@/lib/auth';
import type { Prisma } from '@prisma/client';

export function isMastermind(session: Session): boolean {
  return session.role === 'MASTERMIND';
}

// Ai được delete/rename tài nguyên? MASTERMIND + OWNER thôi (change management).
export function canManageMailResources(session: Session): boolean {
  return session.role === 'MASTERMIND' || session.role === 'OWNER';
}

// Ai được import + create mới? MỌI role authenticated (Jason yêu cầu 2026-08-01).
export function canImportMailResources(_session: Session): boolean {
  return true;
}

// Map session.role → MailResourceAssignment.assignedRole (auto-assign creator).
export function creatorAssignedRole(session: Session): 'OWNER' | 'LEADER' | 'STAFF' {
  const r = session.role;
  if (r === 'MASTERMIND' || r === 'OWNER') return 'OWNER';
  if (r === 'ADMIN' || r === 'MANAGER') return 'LEADER';
  return 'STAFF';  // STAFF, MEDIA_BUYER, VIEWER, unknown → STAFF
}

// Trả về where clause để filter MailResource theo session.
// MASTERMIND: no filter. Others: cascade upward theo dept.
export async function buildMailResourceWhere(session: Session, extra: Prisma.MailResourceWhereInput = {}): Promise<Prisma.MailResourceWhereInput> {
  if (isMastermind(session)) return extra;

  const emp = session.employeeId
    ? await prisma.employee.findUnique({
        where: { id: session.employeeId },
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
