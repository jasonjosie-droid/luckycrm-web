import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { computePayrollForPeriod } from '@/lib/payroll';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const guard = await checkApiRole('LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const body = await req.json().catch(() => ({}));
  const period = body?.period || new Date().toISOString().slice(0, 7);
  try {
    const result = await computePayrollForPeriod(period, session);
    await audit(session, { action: 'PAYROLL.COMPUTE', target: 'payroll', meta: { period, count: result.count }, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
