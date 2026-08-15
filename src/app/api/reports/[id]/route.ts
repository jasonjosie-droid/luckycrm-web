import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole, type Session } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { computeNextDue } from '@/lib/reports';

export const runtime = 'nodejs';

// C3 fix: find-then-verify pattern (mirrors telegram/[id], webhooks/[id]).
// SYSTEM sees all; non-SYSTEM only own workspace.
async function findVisibleReport(session: Session, id: number) {
  const report = await prisma.scheduledReport.findUnique({ where: { id } });
  if (!report) return null;
  if (session.isSystem) return report;
  const ws = await scopeWorkspaceId(session);
  if (ws === undefined || ws === -1) return null;
  return report.workspaceId === ws ? report : null;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'FOUNDER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const existing = await findVisibleReport(session, Number(id));
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  for (const k of ['name', 'kind', 'cron', 'enabled'] as const) if (body[k] !== undefined) data[k] = body[k];
  if (body.channels !== undefined) data.channels = JSON.stringify(body.channels);
  if (body.recipients !== undefined) data.recipients = JSON.stringify(body.recipients);
  if (body.cron) data.nextDueAt = computeNextDue(body.cron);
  const updated = await prisma.scheduledReport.update({ where: { id: Number(id) }, data });
  await audit(session, { action: 'REPORT.UPDATE', target: 'report', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, report: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'FOUNDER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const existing = await findVisibleReport(session, Number(id));
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.scheduledReport.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'REPORT.DELETE', target: 'report', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
