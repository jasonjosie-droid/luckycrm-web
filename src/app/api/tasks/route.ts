import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole, checkApiRole } from '@/lib/auth';
import { visibleEmployeesFilter, isCidVisible } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const STATUS = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELED'];
const PRIORITY = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || undefined;
  const employee = searchParams.get('employee') || undefined;
  const cid = searchParams.get('cid') || undefined;
  const relatedDomain = searchParams.get('relatedDomain') || undefined;

  // audit-wave-1 F-03: LEADER path was unscoped → cross-tenant leak.
  // Scope tasks via assignedEmployee.workspace (mirror SSR /tasks/page.tsx).
  const isMgr = await hasWsRole(session, 'LEADER');
  const empFilter = await visibleEmployeesFilter(session);
  const workspaceTaskFilter = { assignedEmployee: empFilter };
  const roleScope = isMgr
    ? workspaceTaskFilter
    : { AND: [workspaceTaskFilter, { assignedEmployeeId: (await getActiveEmployeeId(session)) ?? -1 }] };
  const tasks = await prisma.task.findMany({
    where: {
      AND: [
        roleScope,
        status ? { status } : {},
        employee ? { assignedEmployeeId: Number(employee) } : {},
        cid ? { relatedCid: cid } : {},
        relatedDomain ? { relatedDomain } : {},
      ],
    },
    include: { assignedEmployee: { select: { name: true } } },
    orderBy: [{ status: 'asc' }, { priority: 'desc' }, { dueDate: 'asc' }],
  });
  return NextResponse.json({ ok: true, items: tasks });
}

export async function POST(req: Request) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  const body = await req.json().catch(() => ({}));
  const { title, description, priority, assignedEmployeeId, relatedCid, relatedCampaignId, relatedDomain, dueDate } = body || {};
  if (!title) return NextResponse.json({ ok: false, error: 'title-required' }, { status: 400 });
  if (priority && !PRIORITY.includes(priority)) return NextResponse.json({ ok: false, error: 'bad-priority' }, { status: 400 });
  // audit-wave-1 F-03: validate assignedEmployeeId + relatedCid belong to caller's workspace.
  if (assignedEmployeeId != null) {
    const empFilter = await visibleEmployeesFilter(session);
    const emp = await prisma.employee.findFirst({ where: { AND: [{ id: Number(assignedEmployeeId) }, empFilter] }, select: { id: true } });
    if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 400 });
  }
  if (relatedCid) {
    if (!await isCidVisible(session, String(relatedCid))) {
      return NextResponse.json({ ok: false, error: 'cid-not-visible' }, { status: 400 });
    }
  }
  try {
    const task = await prisma.task.create({
      data: {
        title, description: description || null,
        priority: priority || 'MEDIUM',
        status: 'TODO',
        assignedEmployeeId: assignedEmployeeId ?? null,
        relatedCid: relatedCid || null,
        relatedCampaignId: relatedCampaignId ?? null,
        relatedDomain: relatedDomain || null,
        dueDate: dueDate || null,
        createdById: session.sub,
      },
    });
    await audit(session, { action: 'TASK.CREATE', target: 'task', targetId: task.id, meta: { title, assignedEmployeeId, relatedCid, relatedDomain }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, task });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
