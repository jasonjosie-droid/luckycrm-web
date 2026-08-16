import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { requireTreasuryRead } from '@/lib/rbac-gate';
import { assignmentRepo } from '@/lib/treasury';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { visibleEmployeesFilter } from '@/lib/access';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  // K4c · D118 · sàn ĐỌC sổ quỹ = LEADER+.
  const gate = await requireTreasuryRead(session);
  if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: 403 });
  const url = new URL(req.url);
  // audit-wave-1 F-13: scope CardAssignment via card.workspaceId.
  const ws = await scopeWorkspaceId(session);
  const rows = await assignmentRepo.listActive({
    cardId: url.searchParams.get('cardId') ? Number(url.searchParams.get('cardId')) : undefined,
    employeeId: url.searchParams.get('employeeId') ? Number(url.searchParams.get('employeeId')) : undefined,
    workspaceId: ws, // undefined (SYSTEM) → all workspaces; else scoped
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'STAFF')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (!body?.cardId || !body?.employeeId) {
    return NextResponse.json({ ok: false, error: 'cardId + employeeId required' }, { status: 400 });
  }
  const cardId = Number(body.cardId);
  const employeeId = Number(body.employeeId);
  // audit-wave-1 F-13: verify BOTH card + employee thuộc caller's workspace.
  const ws = await scopeWorkspaceId(session);
  if (ws !== undefined) {
    const card = await prisma.prepaidCard.findFirst({
      where: { AND: [{ id: cardId }, { workspaceId: ws }] },
      select: { id: true },
    });
    if (!card) return NextResponse.json({ ok: false, error: 'card-not-visible' }, { status: 400 });
    const empFilter = await visibleEmployeesFilter(session);
    const emp = await prisma.employee.findFirst({ where: { AND: [{ id: employeeId }, empFilter] }, select: { id: true } });
    if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 400 });
  }
  const created = await assignmentRepo.create({
    cardId,
    employeeId,
    note: body.note ? String(body.note) : null,
  });
  return NextResponse.json({ ok: true, row: created });
}
