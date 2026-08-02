import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { computeNextDue } from '@/lib/reports';

export const runtime = 'nodejs';

export async function GET() {
  await requireSession();
  const items = await prisma.scheduledReport.findMany({ orderBy: { createdAt: 'asc' } });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { name, kind, cron, channels, recipients, enabled } = body || {};
  if (!name || !kind || !cron) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  const next = computeNextDue(cron);
  const created = await prisma.scheduledReport.create({
    data: {
      name, kind, cron,
      channels: JSON.stringify(channels || ['inapp']),
      recipients: JSON.stringify(recipients || {}),
      enabled: enabled !== false,
      createdById: session.sub,
      nextDueAt: next,
    },
  });
  await audit(session, { action: 'REPORT.CREATE', target: 'report', targetId: created.id, meta: { name, kind, cron }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, report: created });
}
