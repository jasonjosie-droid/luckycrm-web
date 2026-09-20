// K-MONEY-GRAIN kỳ 4 · δ · K-TOPUP-REFUND writer (D407 · D354 · D442 audit)
// Manual body validation (project convention · no zod dep).

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { REFUND_TARGETS, isValidRefundTarget } from '@/lib/topup/refund.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RefundBody = {
  amount: number;
  refundToAccountId: string;
};

function parseBody(input: unknown): { ok: true; value: RefundBody } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'bad body' };
  const b = input as Record<string, unknown>;
  const amount = typeof b.amount === 'number' ? b.amount : Number(b.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'amount must be positive number' };
  const refundToAccountId = typeof b.refundToAccountId === 'string' ? b.refundToAccountId : '';
  if (!isValidRefundTarget(refundToAccountId)) {
    return { ok: false, error: `refundToAccountId must be one of ${REFUND_TARGETS.join(' | ')}` };
  }
  return { ok: true, value: { amount, refundToAccountId } };
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await checkApiRole('FOUNDER');
  if (session instanceof Response) return session;

  const { id } = await params;
  const topupId = Number(id);
  if (!Number.isFinite(topupId)) {
    return NextResponse.json({ ok: false, error: 'invalid topup id' }, { status: 400 });
  }

  const raw = await req.json().catch(() => null);
  const parsed = parseBody(raw);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  const wsId = await scopeWorkspaceId(session);
  const topup = await prisma.campaignTopup.findFirst({
    where: { id: topupId, ...(wsId != null ? { workspaceId: wsId } : {}) },
    select: {
      id: true,
      amount: true,
      currency: true,
      status: true,
      refundAmount: true,
      refundToAccountId: true,
    },
  });
  if (!topup) {
    return NextResponse.json({ ok: false, error: 'topup not found' }, { status: 404 });
  }
  if (topup.status === 'REFUNDED') {
    return NextResponse.json({ ok: false, error: 'already refunded' }, { status: 400 });
  }

  const now = new Date();
  const updated = await prisma.campaignTopup.update({
    where: { id: topupId },
    data: {
      refundAmount: parsed.value.amount,
      refundToAccountId: parsed.value.refundToAccountId,
      refundedAt: now,
      status: 'REFUNDED',
    },
    select: {
      id: true,
      refundAmount: true,
      refundToAccountId: true,
      refundedAt: true,
      status: true,
    },
  });

  // D442 structured audit meta shape · dual-accept preserved via classifier
  await audit(
    session,
    {
      action: 'TOPUP.REFUND_RECORDED',
      target: 'CampaignTopup',
      targetId: topupId,
      ip: ipFromRequest(req),
      meta: {
        kind: 'TOPUP',
        before: {
          status: topup.status,
          refundAmount: topup.refundAmount?.toString() ?? null,
          refundToAccountId: topup.refundToAccountId,
        },
        after: {
          status: 'REFUNDED',
          refundAmount: parsed.value.amount,
          refundToAccountId: parsed.value.refundToAccountId,
        },
        delta: [
          { field: 'status', from: topup.status, to: 'REFUNDED' },
          {
            field: 'refundAmount',
            from: topup.refundAmount?.toString() ?? null,
            to: parsed.value.amount,
          },
          {
            field: 'refundToAccountId',
            from: topup.refundToAccountId,
            to: parsed.value.refundToAccountId,
          },
        ],
      },
    },
  );

  return NextResponse.json({ ok: true, topup: updated });
}
