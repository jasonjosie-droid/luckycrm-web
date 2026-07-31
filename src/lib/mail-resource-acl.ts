// Mail Resource ACL helpers — filter theo role của session (2026-07-31 P2).
// MASTERMIND: see all. Others: rows có assignment userId=sub OR departmentId=user's dept.
import { prisma } from '@/lib/db';
import type { Session } from '@/lib/auth';
import type { Prisma } from '@prisma/client';

export function isMastermind(session: Session): boolean {
  return session.role === 'MASTERMIND';
}

export function canManageMailResources(session: Session): boolean {
  // MASTERMIND + OWNER được create/update/delete/assign. Khác chỉ view.
  return session.role === 'MASTERMIND' || session.role === 'OWNER';
}

// Trả về where clause để filter MailResource theo session.
// MASTERMIND: {} (no filter). Others: assignment match userId OR dept.
export async function buildMailResourceWhere(session: Session, extra: Prisma.MailResourceWhereInput = {}): Promise<Prisma.MailResourceWhereInput> {
  if (isMastermind(session)) return extra;
  const emp = session.employeeId
    ? await prisma.employee.findUnique({ where: { id: session.employeeId }, select: { departmentId: true } })
    : null;
  const deptId = emp?.departmentId ?? null;
  const orConditions: Prisma.MailResourceAssignmentWhereInput[] = [{ userId: session.sub }];
  if (deptId != null) orConditions.push({ departmentId: deptId });
  return {
    ...extra,
    assignments: { some: { OR: orConditions } },
  };
}
