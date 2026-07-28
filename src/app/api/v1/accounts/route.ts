import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireApiKey } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireApiKey(req, 'accounts:read');
  if (auth instanceof Response) return auth;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(500, Math.max(1, Number(searchParams.get('limit')) || 50));
  const skip = Math.max(0, Number(searchParams.get('offset')) || 0);
  const [items, total] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where: {
        ...(searchParams.get('status') ? { computedStatus: searchParams.get('status')! } : {}),
        ...(searchParams.get('project') ? { projectId: Number(searchParams.get('project')) } : {}),
      },
      take: limit, skip,
      orderBy: { updatedAt: 'desc' },
      include: { loginEmail: { select: { loginEmail: true } }, project: { select: { name: true, code: true } }, assignedEmployee: { select: { name: true } } },
    }),
    prisma.googleAdsAccount.count(),
  ]);
  return NextResponse.json({ ok: true, total, limit, offset: skip, items: items.map(mapAccount) });
}

function mapAccount(a: {
  cid: string; accountName: string | null; currency: string | null; timezone: string | null;
  computedStatus: string | null; status: string | null;
  balanceAmount: number | null; currentThresholdAmount: number | null; hiddenLimitAmount: number | null; totalSpendAmount: number | null;
  billingDate: string | null; billingRemainingDays: number | null;
  paymentMethodType: string | null; paymentMethodLast4: string | null; paymentStatus: string | null;
  lastSyncAt: Date | null;
  loginEmail: { loginEmail: string } | null;
  project: { name: string; code: string } | null;
  assignedEmployee: { name: string } | null;
}) {
  return {
    cid: a.cid, accountName: a.accountName, currency: a.currency, timezone: a.timezone,
    status: a.computedStatus, rawStatus: a.status,
    balance: a.balanceAmount, threshold: a.currentThresholdAmount, hiddenLimit: a.hiddenLimitAmount, totalSpend: a.totalSpendAmount,
    billingDate: a.billingDate, billingRemainingDays: a.billingRemainingDays,
    paymentMethod: a.paymentMethodType ? { type: a.paymentMethodType, last4: a.paymentMethodLast4 } : null,
    paymentStatus: a.paymentStatus,
    lastSyncAt: a.lastSyncAt,
    loginEmail: a.loginEmail?.loginEmail || null,
    project: a.project,
    assignedEmployee: a.assignedEmployee?.name || null,
  };
}
