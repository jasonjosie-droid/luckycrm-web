import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { expenseRepo } from '@/lib/treasury';
import { EXPENSE_CATEGORIES } from '@/lib/context-library';
import { positiveAmount } from '@/lib/money-safety';
import { invalidateDashboardBroad } from '@/lib/dashboard/cache-invalidator';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  const rows = await expenseRepo.list({
    workspaceId: await scopeWorkspaceId(session),
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
    category: url.searchParams.get('category') || undefined,
    affiliateOfferId: url.searchParams.get('affiliateOfferId') ? Number(url.searchParams.get('affiliateOfferId')) : undefined,
  });
  return NextResponse.json({ ok: true, rows, categories: EXPENSE_CATEGORIES });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  // audit-wave-2 F-16: LEADER+ auto-pass; MEMBER needs treasury.expense.create power.
  if (!session.isSystem && !await hasWsRole(session, 'LEADER')) {
    const gate = await checkFounderPowerApi('treasury.expense.create');
    if (gate instanceof Response) return gate;
  }
  const body = await req.json().catch(() => ({}));
  if (!body?.date || body?.amount == null || !body?.category || !body?.description || !body?.paidBy) {
    return NextResponse.json({ ok: false, error: 'date+amount+category+description+paidBy required' }, { status: 400 });
  }
  // H1 fix: reject negative/NaN. A negative expense would decrease reported
  // expenses in cashFlowSummary, inflating the net balance.
  const amount = positiveAmount(body.amount);
  if (amount === null) return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  const amountUsd = body.amountUsd != null ? positiveAmount(body.amountUsd) : null;
  if (body.amountUsd != null && amountUsd === null) return NextResponse.json({ ok: false, error: 'amountUsd must be a positive finite number' }, { status: 400 });
  const rateUsd = body.rateUsd != null ? positiveAmount(body.rateUsd) : null;
  if (body.rateUsd != null && rateUsd === null) return NextResponse.json({ ok: false, error: 'rateUsd must be a positive finite number' }, { status: 400 });
  const created = await expenseRepo.create({
    date: String(body.date),
    category: String(body.category),
    description: String(body.description),
    amount,
    currency: body.currency ? String(body.currency) : undefined,
    amountUsd,
    rateUsd,
    paidBy: String(body.paidBy),
    affiliateOfferId: body.affiliateOfferId ? Number(body.affiliateOfferId) : null,
    note: body.note ? String(body.note) : null,
    workspaceId: await writeWorkspaceId(session),
    createdById: session.sub,
  });
  // Dashboard v1 patch P13 · new expense changes W13 chips + W5 netProfit.
  invalidateDashboardBroad();
  return NextResponse.json({ ok: true, row: created });
}
