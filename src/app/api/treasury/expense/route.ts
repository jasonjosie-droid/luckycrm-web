import { NextResponse } from 'next/server';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { expenseRepo } from '@/lib/treasury';
import { EXPENSE_CATEGORIES } from '@/lib/context-library';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  await requireSession();
  const url = new URL(req.url);
  const rows = await expenseRepo.list({
    workspaceId: url.searchParams.get('workspaceId') ? Number(url.searchParams.get('workspaceId')) : undefined,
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
  const body = await req.json().catch(() => ({}));
  if (!body?.date || body?.amount == null || !body?.category || !body?.description || !body?.paidBy) {
    return NextResponse.json({ ok: false, error: 'date+amount+category+description+paidBy required' }, { status: 400 });
  }
  const created = await expenseRepo.create({
    date: String(body.date),
    category: String(body.category),
    description: String(body.description),
    amount: Number(body.amount),
    currency: body.currency ? String(body.currency) : undefined,
    amountUsd: body.amountUsd != null ? Number(body.amountUsd) : null,
    rateUsd: body.rateUsd != null ? Number(body.rateUsd) : null,
    paidBy: String(body.paidBy),
    affiliateOfferId: body.affiliateOfferId ? Number(body.affiliateOfferId) : null,
    note: body.note ? String(body.note) : null,
    workspaceId: body.workspaceId ? Number(body.workspaceId) : null,
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
