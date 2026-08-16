// go-live-3f X1d (2026-08-03): resolve the Employee row for a session in its
// active workspace. Replaces the `session.employeeId` claim, which was 1:1 and
// broke when a user (e.g. a founder) needed HR profiles in multiple workspaces.
//
// Returns null when the user has no Employee at the active ws (e.g. a founder
// who has not yet been provisioned as an Employee there). Callers must handle null.

import { prisma } from './db';
import type { Session } from './auth';
import { resolveEffectiveWorkspaceId } from './effective-workspace-lookup';

// HF-WS-SOURCE (D110b · 2026-08-17): dùng nguồn duy nhất — cookie kẹt
// system-root cho non-SYSTEM ⇒ tự bỏ, tránh trả Employee ở system-root.
export async function getActiveEmployeeId(session: Session): Promise<number | null> {
  const { wsId } = await resolveEffectiveWorkspaceId(session);
  if (!wsId) return null;
  try {
    const emp = await prisma.employee.findFirst({
      where: { workspaceId: wsId, userId: session.sub },
      select: { id: true },
    });
    return emp?.id ?? null;
  } catch {
    return null;
  }
}
