import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canWrite, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter, visibleProjectsFilter } from '@/lib/access';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

const ACTIONS = ['assign-project', 'assign-employee', 'set-note', 'recompute-status', 'delete'] as const;
type Action = typeof ACTIONS[number];

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { cids, action, value } = body as { cids?: string[]; action?: Action; value?: unknown };
  if (!Array.isArray(cids) || cids.length === 0) return NextResponse.json({ ok: false, error: 'no-cids' }, { status: 400 });
  if (!action || !ACTIONS.includes(action)) return NextResponse.json({ ok: false, error: 'bad-action' }, { status: 400 });
  if (action === 'delete' && !await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });

  const baseWhere = await visibleAccountsFilter(session);
  const visibleCids = await prisma.googleAdsAccount.findMany({
    where: { AND: [baseWhere, { cid: { in: cids } }] },
    select: { id: true, cid: true },
  });
  const allowedCids = visibleCids.map((a) => a.cid);
  const skipped = cids.filter((c) => !allowedCids.includes(c));
  if (allowedCids.length === 0) return NextResponse.json({ ok: false, error: 'no-visible-cids', skipped }, { status: 403 });

  let affected = 0;
  if (action === 'assign-project') {
    const projectId = value === null ? null : Number(value);
    // audit-wave-1 F-10: verify target project belongs to caller's workspace.
    if (projectId !== null) {
      const projFilter = await visibleProjectsFilter(session);
      const proj = await prisma.project.findFirst({ where: { AND: [{ id: projectId }, projFilter] }, select: { id: true } });
      if (!proj) return NextResponse.json({ ok: false, error: 'project-not-visible' }, { status: 400 });
    }
    affected = (await prisma.googleAdsAccount.updateMany({ where: { cid: { in: allowedCids } }, data: { projectId } })).count;
  } else if (action === 'assign-employee') {
    const assignedEmployeeId = value === null ? null : Number(value);
    // audit-wave-1 F-10: verify target employee belongs to caller's workspace.
    if (assignedEmployeeId !== null) {
      const empFilter = await visibleEmployeesFilter(session);
      const emp = await prisma.employee.findFirst({ where: { AND: [{ id: assignedEmployeeId }, empFilter] }, select: { id: true } });
      if (!emp) return NextResponse.json({ ok: false, error: 'employee-not-visible' }, { status: 400 });
    }
    affected = (await prisma.googleAdsAccount.updateMany({ where: { cid: { in: allowedCids } }, data: { assignedEmployeeId } })).count;
  } else if (action === 'set-note') {
    const note = value == null ? null : String(value);
    affected = (await prisma.googleAdsAccount.updateMany({ where: { cid: { in: allowedCids } }, data: { note } })).count;
  } else if (action === 'recompute-status') {
    const accounts = await prisma.googleAdsAccount.findMany({ where: { cid: { in: allowedCids } } });
    for (const a of accounts) {
      let computed = 'OK';
      // CANON §4c · 2026-08-06: CANCELLED không hạ về SUSPENDED (xem cid.ts).
      if (a.status === 'CANCELLED' || a.status === 'CANCELED') computed = 'CANCELLED';
      else if (a.status === 'SUSPENDED') computed = 'SUSPENDED';
      else if (a.status === 'LIMITED') computed = 'LIMITED';
      else if (a.paymentStatus === 'PAYMENT_ISSUE') computed = 'PAYMENT_ISSUE';
      else if (a.billingRemainingDays != null && a.billingRemainingDays <= 5 && a.billingRemainingDays >= 0) computed = 'PAYMENT_DUE_SOON';
      else if (a.lastSyncAt && Date.now() - a.lastSyncAt.getTime() > 60 * 60 * 1000) computed = 'NO_DATA';
      await prisma.googleAdsAccount.update({ where: { id: a.id }, data: { computedStatus: computed } });
      affected++;
    }
  } else if (action === 'delete') {
    affected = (await prisma.googleAdsAccount.deleteMany({ where: { cid: { in: allowedCids } } })).count;
  }

  await audit(session, { action: 'ACCOUNT.BULK_' + action.toUpperCase().replace(/-/g, '_'), meta: { count: affected, action, value, skipped: skipped.length }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, affected, skipped });
}
