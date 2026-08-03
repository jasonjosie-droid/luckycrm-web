import { NextResponse } from 'next/server';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { computePayrollForPeriod } from '@/lib/payroll';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MANAGER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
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
