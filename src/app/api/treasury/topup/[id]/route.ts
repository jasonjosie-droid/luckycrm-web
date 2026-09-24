// K-TOPUP-CRUD-α+ γ (2026-09-05 · D354 vế i): PATCH + DELETE Topup.
//
// Khuôn theo /api/treasury/fund/[id]/route.ts (LEADER floor · D92a · workspace ownership
// with SYSTEM bypass · 404-on-mismatch to avoid existence leak). PATCH extends with the
// Taxonomy + FK + money-safety validators from ../route.ts POST — reused via
// ../_helpers/account-types.ts (γ extract). Rate giá vốn drift accepted per D355 — no
// closed-book gate (D273 chốt-sổ deliberately NOT applied to Topup per D354 VI-block).
//
// D-refs: D354 · D355 · D092 · D091 (N/A · sold-rows lock scope is CommissionEntry) · D058 · D041

import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { requireTreasuryWrite } from '@/lib/rbac-gate';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { topupRepo } from '@/lib/treasury';
import { prisma } from '@/lib/db';
import { positiveAmount } from '@/lib/money-safety';
import { TOPUP_STATUSES } from '@/lib/context-library';
import { loadAccountTypes } from '../_helpers/account-types';

export const runtime = 'nodejs';

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const guard = await requireTreasuryWrite(session);
  if (guard instanceof Response) return guard;

  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const row = await topupRepo.findById(id);
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  // Ownership (D464 · HF-1): EVERY session — elevated included — must match the
  // current write workspace; cross-tenant stays an opaque 404 (D465).
  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null || row.workspaceId !== workspaceId) {
    return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));

  // Money-field validators (only when field provided — PATCH is partial).
  let amount: number | undefined;
  if (body.amount !== undefined) {
    const v = positiveAmount(body.amount);
    if (v === null) return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
    amount = v;
  }
  let amountSource: number | null | undefined;
  if (body.amountSource !== undefined) {
    if (body.amountSource === null) {
      amountSource = null;
    } else {
      const v = positiveAmount(body.amountSource);
      if (v === null) return NextResponse.json({ ok: false, error: 'amountSource must be a positive finite number' }, { status: 400 });
      amountSource = v;
    }
  }
  let rateVndPerUnit: number | null | undefined;
  if (body.rateVndPerUnit !== undefined) {
    if (body.rateVndPerUnit === null) {
      rateVndPerUnit = null;
    } else {
      const v = positiveAmount(body.rateVndPerUnit);
      if (v === null) return NextResponse.json({ ok: false, error: 'rateVndPerUnit must be a positive finite number' }, { status: 400 });
      rateVndPerUnit = v;
    }
  }

  // amountSource ≥ amount invariant (phí không âm). Merge post-body-values with existing
  // row so a PATCH that only touches one side still gets checked against the other.
  const finalAmount = amount ?? Number(row.amount);
  const finalSource =
    amountSource === undefined ? (row.amountSource == null ? null : Number(row.amountSource)) : amountSource;
  if (finalSource != null && finalSource < finalAmount) {
    return NextResponse.json({ ok: false, error: 'amountSource (Tiền Chuyển) must be ≥ amount (Quỹ Ads) — phí không âm' }, { status: 400 });
  }

  // Validate accountType if provided (Taxonomy · D90 · shared helper from γ extract).
  if (body.accountType !== undefined && body.accountType !== null) {
    const allowed = await loadAccountTypes(workspaceId ?? null);
    if (!allowed.has(String(body.accountType))) {
      return NextResponse.json(
        { ok: false, error: `accountType "${body.accountType}" not in Taxonomy(kind=ACCOUNT_TYPE) — allowed: ${[...allowed].join('|')}` },
        { status: 400 },
      );
    }
  }

  // Validate destinationAccountId if provided (D354 vế ii · FK + workspace-scoped).
  // Explicit null is allowed here for parity with schema nullability, but the POST
  // validator (γ') rejects null on create per D354 vế ii — PATCH may loosen it
  // (edge case: null-out a row while migrating grandfathered data · D079).
  if (body.destinationAccountId !== undefined && body.destinationAccountId !== null) {
    const destId = Number(body.destinationAccountId);
    if (!Number.isFinite(destId)) {
      return NextResponse.json({ ok: false, error: 'destinationAccountId must be a valid id' }, { status: 400 });
    }
    const destAcc = await prisma.treasuryAccount.findFirst({
      where: {
        id: destId,
        active: true,
        ...(workspaceId != null ? { workspaceId } : {}),
      },
      select: { id: true },
    });
    if (!destAcc) {
      return NextResponse.json({ ok: false, error: 'destinationAccountId not found or inactive in this workspace' }, { status: 400 });
    }
  }

  // Validate status if provided (closed enum · TOPUP_STATUSES). Widen tuple to
  // readonly string[] for `.includes` — the tuple's literal-union element type would
  // reject a runtime `string` argument (TS2345). Runtime check is unchanged.
  if (body.status !== undefined && !(TOPUP_STATUSES as readonly string[]).includes(String(body.status))) {
    return NextResponse.json(
      { ok: false, error: `status must be one of ${TOPUP_STATUSES.join('|')}` },
      { status: 400 },
    );
  }

  const updated = await topupRepo.update(id, {
    ...(body.date !== undefined ? { date: String(body.date) } : {}),
    ...(body.affiliateOfferId !== undefined
      ? { affiliateOfferId: body.affiliateOfferId == null ? null : Number(body.affiliateOfferId) }
      : {}),
    ...(body.destinationAccountId !== undefined
      ? { destinationAccountId: body.destinationAccountId == null ? null : Number(body.destinationAccountId) }
      : {}),
    ...(body.cid !== undefined ? { cid: body.cid == null ? null : String(body.cid) } : {}),
    ...(body.accountType !== undefined ? { accountType: String(body.accountType) } : {}),
    ...(amount !== undefined ? { amount } : {}),
    ...(amountSource !== undefined ? { amountSource } : {}),
    ...(body.currency !== undefined ? { currency: String(body.currency) } : {}),
    ...(body.currencyId !== undefined ? { currencyId: body.currencyId == null ? null : Number(body.currencyId) } : {}),
    ...(rateVndPerUnit !== undefined ? { rateVndPerUnit } : {}),
    ...(body.status !== undefined ? { status: String(body.status) } : {}),
    ...(body.fundContributionId !== undefined
      ? { fundContributionId: body.fundContributionId == null ? null : Number(body.fundContributionId) }
      : {}),
    ...(body.paidBy !== undefined ? { paidBy: body.paidBy == null ? null : String(body.paidBy) } : {}),
    ...(body.note !== undefined ? { note: body.note == null ? null : String(body.note) } : {}),
  });

  return NextResponse.json({ ok: true, row: updated });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const guard = await requireTreasuryWrite(session);
  if (guard instanceof Response) return guard;

  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const row = await topupRepo.findById(id);
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  // Ownership (D464 · HF-1): EVERY session — elevated included — must match the
  // current write workspace; cross-tenant stays an opaque 404 (D465).
  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null || row.workspaceId !== workspaceId) {
    return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  }

  await topupRepo.delete(id);
  return NextResponse.json({ ok: true });
}
