import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { fundRepo } from '@/lib/treasury';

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
  if (!await hasWsRole(session, 'MEMBER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (!body?.date || body?.amount == null || !body?.contributor) {
    return NextResponse.json({ ok: false, error: 'date + amount + contributor required' }, { status: 400 });
  }
  const created = await fundRepo.create({
    date: String(body.date),
    amount: Number(body.amount),
    currency: body.currency ? String(body.currency) : undefined,
    contributor: String(body.contributor),
    rateUsd: body.rateUsd != null ? Number(body.rateUsd) : null,
    note: body.note ? String(body.note) : null,
    workspaceId: await writeWorkspaceId(session),
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
