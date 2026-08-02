import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { isCidVisible } from '@/lib/access';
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
  if (body.projectId !== undefined) data.projectId = body.projectId === null ? null : Number(body.projectId);
  if (body.assignedEmployeeId !== undefined) data.assignedEmployeeId = body.assignedEmployeeId === null ? null : Number(body.assignedEmployeeId);
  if (body.note !== undefined) data.note = body.note;
  try {
    const updated = await prisma.googleAdsAccount.update({ where: { cid }, data });
    await audit(session, { action: 'ACCOUNT.UPDATE_ASSIGN', target: 'account', targetId: updated.id, meta: { cid, changed: Object.keys(data) }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, account: updated });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
