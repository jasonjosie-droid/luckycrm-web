import { NextResponse } from 'next/server';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { topupRepo } from '@/lib/treasury';
import { TOPUP_ACCOUNT_TYPES, TOPUP_STATUSES } from '@/lib/context-library';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  await requireSession();
  const url = new URL(req.url);
  const rows = await topupRepo.list({
    workspaceId: url.searchParams.get('workspaceId') ? Number(url.searchParams.get('workspaceId')) : undefined,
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
  const created = await topupRepo.create({
    date: String(body.date),
    affiliateOfferId: Number(body.affiliateOfferId),
    cid: body.cid ? String(body.cid) : null,
    accountType: body.accountType ? String(body.accountType) : undefined,
    amount: Number(body.amount),
    currency: body.currency ? String(body.currency) : undefined,
    amountUsd: body.amountUsd != null ? Number(body.amountUsd) : null,
    rateUsd: body.rateUsd != null ? Number(body.rateUsd) : null,
    feeAmount: body.feeAmount != null ? Number(body.feeAmount) : null,
    status: body.status ? String(body.status) : undefined,
    fundContributionId: body.fundContributionId ? Number(body.fundContributionId) : null,
    paidBy: body.paidBy ? String(body.paidBy) : null,
    note: body.note ? String(body.note) : null,
    workspaceId: body.workspaceId ? Number(body.workspaceId) : null,
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
