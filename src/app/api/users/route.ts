import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { visibleEmployeesFilter } from '@/lib/access';

export const runtime = 'nodejs';

export async function GET() {
  // D472 (HF-1): API gate → 401 no session / 403 wrong role (was the page redirect helper).
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;
  // HF-WS-SOURCE (D110b): nguồn duy nhất, lọc system-root cho non-SYSTEM.
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  // audit-wave-3 F-33: mirror SSR /users page — scope by workspace membership.
  // Non-SYSTEM: only users linked to an employee in active ws + workspace members.
  const [empFilter] = await Promise.all([visibleEmployeesFilter(session)]);
  // D464 (Block 2a): EVERY session — incl. elevated — sees only users tied to its
  // OWN workspace (via Employee/Membership); no cross-tenant all-users list.
  const usersWhere = {
    OR: [
      { employees: { some: empFilter } },
      { memberships: { some: { workspaceId: activeWs ?? -1 } } },
    ],
  };
  // go-live-3f X1c: User 1:N Employee. Expose linked Employee id for active ws only.
  const rawUsers = await prisma.user.findMany({
    where: usersWhere,
    orderBy: { createdAt: 'asc' },
    select: {
      id: true, email: true, name: true, role: true, status: true, lastLoginAt: true, createdAt: true,
      employees: activeWs
        ? { where: { workspaceId: activeWs }, select: { id: true }, take: 1 }
        : { select: { id: true }, take: 0 },
    },
  });
  const items = rawUsers.map((u) => ({
    id: u.id, email: u.email, name: u.name, role: u.role, status: u.status,
    lastLoginAt: u.lastLoginAt, createdAt: u.createdAt,
    employeeId: u.employees[0]?.id ?? null,
  }));
  return NextResponse.json({ ok: true, items });
}

// K13 · V8 (D122b · D99 vế 3 · LUẬT MẸ) — POST /api/users BỎ HẲN.
// Cửa duy nhất để "cho người này vào làm" nay là /workspaces (tạo Invite có gắn email),
// người nhận tự đặt mật khẩu qua /invite/[code] (D122c). Giữ POST ở đây = giữ đường
// thứ hai đẻ tài khoản không qua Invite ⇒ hỏng V9c (bỏ được kiểm mã).
// Test guard (h) đo: 0 route POST/PUT nào tạo User bên ngoài invite-guard/signup flow.
