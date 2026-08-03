import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { isCidVisible, visibleProjectsFilter, visibleEmployeesFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function PUT(req: Request, { params }: { params: Promise<{ cid: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { cid } = await params;
  // P-C: reject writes to a CID outside the caller's visibility (cross-workspace IDOR).
  if (!(await isCidVisible(session, cid))) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  if (body.projectId !== undefined) {
    // H7 fix: previously accepted any projectId; a MEMBER could link their
    // account to another tenant's project (integer enumeration) and that
    // project's name would then surface on the account's detail view.
    // Copy the pattern from employees/[id] and projects/[id].
    if (body.projectId === null) {
      data.projectId = null;
    } else {
      const projFilter = await visibleProjectsFilter(session);
      const proj = await prisma.project.findFirst({ where: { AND: [{ id: Number(body.projectId) }, projFilter] }, select: { id: true } });
      if (!proj) return NextResponse.json({ ok: false, error: 'project-not-visible' }, { status: 400 });
      data.projectId = proj.id;
    }
  }
  if (body.assignedEmployeeId !== undefined) {
    // H7 fix: same class of IDOR — verify assignedEmployeeId is visible.
    if (body.assignedEmployeeId === null) {
      data.assignedEmployeeId = null;
    } else {
      const empFilter = await visibleEmployeesFilter(session);
      const emp = await prisma.employee.findFirst({ where: { AND: [{ id: Number(body.assignedEmployeeId) }, empFilter] }, select: { id: true } });
      if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 400 });
      data.assignedEmployeeId = emp.id;
    }
  }
  if (body.note !== undefined) data.note = body.note;
  try {
    const updated = await prisma.googleAdsAccount.update({ where: { cid }, data });
    await audit(session, { action: 'ACCOUNT.UPDATE_ASSIGN', target: 'account', targetId: updated.id, meta: { cid, changed: Object.keys(data) }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, account: updated });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
