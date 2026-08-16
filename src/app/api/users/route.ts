import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { requireRole, ROLES , hasWsRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireRole('FOUNDER');
  // HF-WS-SOURCE (D110b): nguồn duy nhất, lọc system-root cho non-SYSTEM.
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  // audit-wave-3 F-33: mirror SSR /users page — scope by workspace membership.
  // Non-SYSTEM: only users linked to an employee in active ws + workspace members.
  const [empFilter] = await Promise.all([visibleEmployeesFilter(session)]);
  const usersWhere = session.isSystem
    ? {}
    : {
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

export async function POST(req: Request) {
  const session = await requireRole('FOUNDER');
  const body = await req.json().catch(() => ({}));
  const { email, password, name, role, employeeId } = body || {};
  if (!email || !password || !name || !role) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  if (!ROLES.includes(role)) return NextResponse.json({ ok: false, error: 'bad-role' }, { status: 400 });
  if (role === 'FOUNDER' && !(await hasWsRole(session, 'FOUNDER'))) return NextResponse.json({ ok: false, error: 'only-founder-can-create-founder' }, { status: 403 });
  if (password.length < 6) return NextResponse.json({ ok: false, error: 'password-too-short' }, { status: 400 });
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return NextResponse.json({ ok: false, error: 'email-exists' }, { status: 400 });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, passwordHash, name, role, status: 'ACTIVE' },
  });
  // Optional link: if caller provided employeeId, wire Employee.userId (must be in caller's ws).
  if (employeeId) {
    // HF-WS-SOURCE (D110b): nguồn duy nhất, lọc system-root cho non-SYSTEM.
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
    if (activeWs) {
      await prisma.employee.updateMany({
        where: { id: Number(employeeId), workspaceId: activeWs, userId: null },
        data: { userId: user.id },
      });
    }
  }
  await audit(session, { action: 'USER.CREATE', target: 'user', targetId: user.id, meta: { email, role }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, user: { id: user.id, email: user.email, name: user.name, role: user.role } });
}
