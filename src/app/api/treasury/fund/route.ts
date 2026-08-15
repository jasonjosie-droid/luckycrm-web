import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { requireTreasuryWrite } from '@/lib/rbac-gate';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { fundRepo } from '@/lib/treasury';
import { positiveAmount } from '@/lib/money-safety';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  // P-B.3 fix: explicit workspace filter (client workspaceId param dropped).
  const rows = await fundRepo.list({
    workspaceId: await scopeWorkspaceId(session),
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
    contributor: url.searchParams.get('contributor') || undefined,
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  const gate = await requireTreasuryWrite(session);
  if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (!body?.date || body?.amount == null || !body?.contributor) {
    return NextResponse.json({ ok: false, error: 'date + amount + contributor required' }, { status: 400 });
  }
  // H1 fix: reject negative/NaN/Infinity amounts. Negative contribution would
  // invert the netBalance sign in treasury/service.cashFlowSummary.
  const amount = positiveAmount(body.amount);
  if (amount === null) return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  const rateUsd = body.rateUsd != null ? positiveAmount(body.rateUsd) : null;
  if (body.rateUsd != null && rateUsd === null) return NextResponse.json({ ok: false, error: 'rateUsd must be a positive finite number' }, { status: 400 });
  const created = await fundRepo.create({
    date: String(body.date),
    amount,
    currency: body.currency ? String(body.currency) : undefined,
    contributor: String(body.contributor),
    rateUsd,
    note: body.note ? String(body.note) : null,
    workspaceId: await writeWorkspaceId(session),
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
