import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { runReport } from '@/lib/reports';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const out = await runReport(Number(id));
  await audit(session, { action: 'REPORT.RUN', target: 'report', targetId: id, meta: out, ip: ipFromRequest(req) });
  return NextResponse.json(out);
}
