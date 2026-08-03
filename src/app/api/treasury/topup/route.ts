import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { topupRepo } from '@/lib/treasury';
import { TOPUP_ACCOUNT_TYPES, TOPUP_STATUSES } from '@/lib/context-library';
import { positiveAmount, nonNegativeAmount } from '@/lib/money-safety';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  const rows = await topupRepo.list({
    workspaceId: await scopeWorkspaceId(session),
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
    affiliateOfferId: url.searchParams.get('affiliateOfferId') ? Number(url.searchParams.get('affiliateOfferId')) : undefined,
    cid: url.searchParams.get('cid') || undefined,
    status: url.searchParams.get('status') || undefined,
  });
  return NextResponse.json({ ok: true, rows, accountTypes: TOPUP_ACCOUNT_TYPES, statuses: TOPUP_STATUSES });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (!body?.date || body?.amount == null || !body?.affiliateOfferId) {
    return NextResponse.json({ ok: false, error: 'date+amount+affiliateOfferId required' }, { status: 400 });
  }
  // H1 fix: reject negative/NaN. Negative topup would decrease reported topups
  // in cashFlowSummary; negative fee would silently subtract from account cost.
  const amount = positiveAmount(body.amount);
  if (amount === null) return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  const amountUsd = body.amountUsd != null ? positiveAmount(body.amountUsd) : null;
  if (body.amountUsd != null && amountUsd === null) return NextResponse.json({ ok: false, error: 'amountUsd must be a positive finite number' }, { status: 400 });
  const rateUsd = body.rateUsd != null ? positiveAmount(body.rateUsd) : null;
  if (body.rateUsd != null && rateUsd === null) return NextResponse.json({ ok: false, error: 'rateUsd must be a positive finite number' }, { status: 400 });
  const feeAmount = body.feeAmount != null ? nonNegativeAmount(body.feeAmount) : null;
  if (body.feeAmount != null && feeAmount === null) return NextResponse.json({ ok: false, error: 'feeAmount must be a non-negative finite number' }, { status: 400 });
  const created = await topupRepo.create({
    date: String(body.date),
    affiliateOfferId: Number(body.affiliateOfferId),
    cid: body.cid ? String(body.cid) : null,
    accountType: body.accountType ? String(body.accountType) : undefined,
    amount,
    currency: body.currency ? String(body.currency) : undefined,
    amountUsd,
    rateUsd,
    feeAmount,
    status: body.status ? String(body.status) : undefined,
    fundContributionId: body.fundContributionId ? Number(body.fundContributionId) : null,
    paidBy: body.paidBy ? String(body.paidBy) : null,
    note: body.note ? String(body.note) : null,
    workspaceId: await writeWorkspaceId(session),
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
