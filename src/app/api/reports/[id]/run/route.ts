import { NextResponse } from 'next/server';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { runReport } from '@/lib/reports';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const out = await runReport(Number(id));
  await audit(session, { action: 'REPORT.RUN', target: 'report', targetId: id, meta: out, ip: ipFromRequest(req) });
  return NextResponse.json(out);
}
