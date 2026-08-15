import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, type Session } from '@/lib/auth';
import { canManageMailResources } from '@/lib/mail-resource-acl';
import { visibleEmployeesFilter, visibleDepartmentsFilter } from '@/lib/access';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// audit-wave-1 F-07: verify mail resource thuộc caller's workspace before mutating assignments.
async function findVisibleResource(session: Session, id: number) {
  const ws = await scopeWorkspaceId(session);
  const where = ws === undefined ? { id } : { AND: [{ id }, { workspaceId: ws }] };
  return prisma.mailResource.findFirst({ where, select: { id: true } });
}

// POST /api/mail-resources/[id]/assignments — add label.
// Body: { targetType: 'USER'|'DEPT', userId?, departmentId?, assignedRole: 'FOUNDER'|'LEADER'|'STAFF'|'DEPT' }
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!(await canManageMailResources(session))) {
    return NextResponse.json({ ok: false, error: 'forbidden', need: 'FOUNDER or SYSTEM' }, { status: 403 });
  }
  const { id } = await ctx.params;
  const idNum = Number(id);
  if (!Number.isFinite(idNum)) return NextResponse.json({ ok: false, error: 'invalid-id' }, { status: 400 });
  // F-07: assert resource visible + scope target userId/departmentId to caller's workspace.
  const exists = await findVisibleResource(session, idNum);
  if (!exists) return NextResponse.json({ ok: false, error: 'resource-not-found' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const targetType = String(body?.targetType || '');
  const assignedRole = String(body?.assignedRole || '');
  if (!['USER', 'DEPT'].includes(targetType)) {
    return NextResponse.json({ ok: false, error: 'invalid-targetType' }, { status: 400 });
  }
  if (!['FOUNDER', 'LEADER', 'STAFF', 'DEPT'].includes(assignedRole)) {
    return NextResponse.json({ ok: false, error: 'invalid-assignedRole' }, { status: 400 });
  }
  const userId = targetType === 'USER' ? Number(body?.userId) : null;
  const departmentId = targetType === 'DEPT' ? Number(body?.departmentId) : null;
  if (targetType === 'USER' && !Number.isFinite(userId)) {
    return NextResponse.json({ ok: false, error: 'userId-required' }, { status: 400 });
  }
  if (targetType === 'DEPT' && !Number.isFinite(departmentId)) {
    return NextResponse.json({ ok: false, error: 'departmentId-required' }, { status: 400 });
  }
  // F-07: verify target user has Employee in caller's workspace, OR target dept in caller's workspace.
  if (!session.isSystem) {
    if (targetType === 'USER' && userId != null) {
      const empFilter = await visibleEmployeesFilter(session);
      const emp = await prisma.employee.findFirst({ where: { AND: [{ userId }, empFilter] }, select: { id: true } });
      if (!emp) return NextResponse.json({ ok: false, error: 'user-not-in-workspace' }, { status: 400 });
    }
    if (targetType === 'DEPT' && departmentId != null) {
      const deptFilter = await visibleDepartmentsFilter(session);
      const dept = await prisma.department.findFirst({ where: { AND: [{ id: departmentId }, deptFilter] }, select: { id: true } });
      if (!dept) return NextResponse.json({ ok: false, error: 'department-not-in-workspace' }, { status: 400 });
    }
  }
  try {
    const created = await prisma.mailResourceAssignment.create({
      data: {
        mailResourceId: idNum,
        targetType,
        userId,
        departmentId,
        assignedRole,
        assignedBy: session.sub,
      },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        department: { select: { id: true, name: true, code: true } },
      },
    });
    await audit(session, {
      action: 'MAIL_RESOURCE_ASSIGN.CREATE', target: 'mail-resource', targetId: idNum,
      meta: { assignedRole, userId, departmentId }, ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, assignment: created });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}

// DELETE /api/mail-resources/[id]/assignments?assignId=N — remove label.
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!(await canManageMailResources(session))) {
    return NextResponse.json({ ok: false, error: 'forbidden', need: 'FOUNDER or SYSTEM' }, { status: 403 });
  }
  const { id } = await ctx.params;
  const idNum = Number(id);
  const url = new URL(req.url);
  const assignId = Number(url.searchParams.get('assignId') || '');
  if (!Number.isFinite(idNum) || !Number.isFinite(assignId)) {
    return NextResponse.json({ ok: false, error: 'invalid-id-or-assignId' }, { status: 400 });
  }
  // audit-wave-1 F-27: verify mail resource visible before delete assignment.
  const exists = await findVisibleResource(session, idNum);
  if (!exists) return NextResponse.json({ ok: false, error: 'assignment-not-found' }, { status: 404 });
  const existing = await prisma.mailResourceAssignment.findFirst({
    where: { id: assignId, mailResourceId: idNum },
  });
  if (!existing) return NextResponse.json({ ok: false, error: 'assignment-not-found' }, { status: 404 });
  await prisma.mailResourceAssignment.delete({ where: { id: assignId } });
  await audit(session, {
    action: 'MAIL_RESOURCE_ASSIGN.DELETE', target: 'mail-resource', targetId: idNum,
    meta: { assignId, assignedRole: existing.assignedRole }, ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true });
}
