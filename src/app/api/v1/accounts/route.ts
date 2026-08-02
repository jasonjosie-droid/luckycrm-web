import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireApiKey } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// AU2 (2026-08-02) — additive USD fields exposed so external consumers can compute
// cross-currency aggregates correctly. Native fields kept for backward compat.
function n(v: unknown): number | null {
  if (v == null) return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

export async function GET(req: Request) {
  const auth = await requireApiKey(req, 'accounts:read');
  if (auth instanceof Response) return auth;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(500, Math.max(1, Number(searchParams.get('limit')) || 50));
  const skip = Math.max(0, Number(searchParams.get('offset')) || 0);
  // P2.D: scope by ApiKey's workspaceId unless MASTERMIND-owned key.
  const wsFilter = auth.isMastermind ? {} : { workspaceId: auth.workspaceId };
  const where = {
    AND: [
      wsFilter,
      searchParams.get('status') ? { computedStatus: searchParams.get('status')! } : {},
      searchParams.get('project') ? { projectId: Number(searchParams.get('project')) } : {},
    ],
  };
  const [items, total] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where,
      take: limit, skip,
      orderBy: { updatedAt: 'desc' },
      include: { loginEmail: { select: { loginEmail: true } }, project: { select: { name: true, code: true } }, assignedEmployee: { select: { name: true } } },
    }),
    prisma.googleAdsAccount.count({ where }),
  ]);
  return NextResponse.json({ ok: true, total, limit, offset: skip, items: items.map(mapAccount) });
}

function mapAccount(a: {
  cid: string; accountName: string | null; currency: string | null; timezone: string | null;
  computedStatus: string | null; status: string | null;
  balanceAmount: unknown; currentThresholdAmount: unknown; hiddenLimitAmount: unknown; totalSpendAmount: unknown;
  billingDate: string | null; billingRemainingDays: number | null;
  paymentMethodType: string | null; paymentMethodLast4: string | null; paymentStatus: string | null;
  lastSyncAt: Date | null;
  loginEmail: { loginEmail: string } | null;
  project: { name: string; code: string } | null;
  assignedEmployee: { name: string } | null;
  // AU2 (2026-08-02) — USD-frozen columns:
  spendTotalUsd?: unknown;
  balanceAmountUsd?: unknown;
  netCostUsd?: unknown;
  paymentsTotalUsd?: unknown;
  convRateUsd?: unknown;
  convRateAt?: Date | null;
}) {
  return {
    cid: a.cid, accountName: a.accountName, currency: a.currency, timezone: a.timezone,
    status: a.computedStatus, rawStatus: a.status,
    balance: n(a.balanceAmount), threshold: n(a.currentThresholdAmount), hiddenLimit: n(a.hiddenLimitAmount), totalSpend: n(a.totalSpendAmount),
    // AU2 — USD-normalized (Wise-frozen at sync time). null when Wise fetch failed or currency unknown.
    totalSpendUsd: n(a.spendTotalUsd),
    balanceUsd: n(a.balanceAmountUsd),
    netCostUsd: n(a.netCostUsd),
    paymentsTotalUsd: n(a.paymentsTotalUsd),
    convRateUsd: n(a.convRateUsd),
    convRateAt: a.convRateAt ? a.convRateAt.toISOString() : null,
    billingDate: a.billingDate, billingRemainingDays: a.billingRemainingDays,
    paymentMethod: a.paymentMethodType ? { type: a.paymentMethodType, last4: a.paymentMethodLast4 } : null,
    paymentStatus: a.paymentStatus,
    lastSyncAt: a.lastSyncAt,
    loginEmail: a.loginEmail?.loginEmail || null,
    project: a.project,
    assignedEmployee: a.assignedEmployee?.name || null,
  };
}
