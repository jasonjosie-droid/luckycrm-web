import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { requireTreasuryWrite, requireTreasuryRead } from '@/lib/rbac-gate';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { topupRepo } from '@/lib/treasury';
import { TOPUP_STATUSES } from '@/lib/context-library';
import { prisma } from '@/lib/db';
import { positiveAmount } from '@/lib/money-safety';
import { loadAccountTypes } from './_helpers/account-types';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  // K4c · D118 · sàn ĐỌC sổ quỹ = LEADER+. K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryRead(session);
  if (guard instanceof Response) return guard;
  const url = new URL(req.url);
  const ws = await scopeWorkspaceId(session);
  const rows = await topupRepo.list({
    workspaceId: ws,
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
    affiliateOfferId: url.searchParams.get('affiliateOfferId') ? Number(url.searchParams.get('affiliateOfferId')) : undefined,
    cid: url.searchParams.get('cid') || undefined,
    status: url.searchParams.get('status') || undefined,
  });
  const accountTypes = [...(await loadAccountTypes(ws ?? null))];
  return NextResponse.json({ ok: true, rows, accountTypes, statuses: TOPUP_STATUSES });
}

export async function POST(req: Request) {
  const session = await requireSession();
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryWrite(session);
  if (guard instanceof Response) return guard;
  const body = await req.json().catch(() => ({}));
  // K-TOPUP-CRUD-α+ γ' (D354 vế iii): affiliateOfferId dropped from required set.
  if (!body?.date || body?.amount == null) {
    return NextResponse.json({ ok: false, error: 'date+amount required' }, { status: 400 });
  }
  // H1 fix: reject negative/NaN. Negative topup would decrease reported topups
  // in cashFlowSummary; negative amountSource would silently subtract from account cost.
  const amount = positiveAmount(body.amount);            // lượng ĐÍCH (Quỹ Ads)
  if (amount === null) return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  const amountSource = body.amountSource != null ? positiveAmount(body.amountSource) : null;
  if (body.amountSource != null && amountSource === null) return NextResponse.json({ ok: false, error: 'amountSource must be a positive finite number' }, { status: 400 });
  const rateVndPerUnit = body.rateVndPerUnit != null ? positiveAmount(body.rateVndPerUnit) : null;
  if (body.rateVndPerUnit != null && rateVndPerUnit === null) return NextResponse.json({ ok: false, error: 'rateVndPerUnit must be a positive finite number' }, { status: 400 });

  const ws = await writeWorkspaceId(session);
  const rawAt = body.accountType ? String(body.accountType) : undefined;
  if (rawAt) {
    const allowed = await loadAccountTypes(ws ?? null);
    if (!allowed.has(rawAt)) {
      return NextResponse.json(
        { ok: false, error: `accountType "${rawAt}" not in Taxonomy(kind=ACCOUNT_TYPE) — allowed: ${[...allowed].join('|')}` },
        { status: 400 },
      );
    }
  }
  // amountSource < amount → phí âm (nghi ngờ) → chặn.
  if (amountSource != null && amountSource < amount) {
    return NextResponse.json({ ok: false, error: 'amountSource (Tiền Chuyển) must be ≥ amount (Quỹ Ads) — phí không âm' }, { status: 400 });
  }
  // K-TOPUP-CRUD-α+ γ' (D354 vế ii): destinationAccountId REQUIRED at API layer,
  // FK-validated (active + ws-scoped) — semantic mirror of destinationAccount NOT NULL
  // constraint we deliberately did NOT put in schema per D079 (pre-golive grandfathered).
  if (body.destinationAccountId == null) {
    return NextResponse.json({ ok: false, error: 'destinationAccountId required (Nạp vào phải chọn nơi giữ tiền)' }, { status: 400 });
  }
  const destId = Number(body.destinationAccountId);
  if (!Number.isFinite(destId)) {
    return NextResponse.json({ ok: false, error: 'destinationAccountId must be a valid id' }, { status: 400 });
  }
  const destAcc = await prisma.treasuryAccount.findFirst({
    where: {
      id: destId,
      active: true,
      ...(ws != null ? { workspaceId: ws } : {}),
    },
    select: { id: true },
  });
  if (!destAcc) {
    return NextResponse.json({ ok: false, error: 'destinationAccountId not found or inactive in this workspace' }, { status: 400 });
  }
  const created = await topupRepo.create({
    date: String(body.date),
    affiliateOfferId: body.affiliateOfferId != null ? Number(body.affiliateOfferId) : null,
    destinationAccountId: destId,
    cid: body.cid ? String(body.cid) : null,
    accountType: rawAt,
    amount,
    amountSource,
    currency: body.currency ? String(body.currency) : undefined,
    currencyId: body.currencyId != null ? Number(body.currencyId) : null,
    rateVndPerUnit,
    status: body.status ? String(body.status) : undefined,
    fundContributionId: body.fundContributionId ? Number(body.fundContributionId) : null,
    paidBy: body.paidBy ? String(body.paidBy) : null,
    note: body.note ? String(body.note) : null,
    workspaceId: ws,
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
