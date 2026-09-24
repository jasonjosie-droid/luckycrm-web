import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireApiKey } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireApiKey(req, 'campaigns:read');
  if (auth instanceof Response) return auth;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(500, Math.max(1, Number(searchParams.get('limit')) || 50));
  const skip = Math.max(0, Number(searchParams.get('offset')) || 0);
  const cid = searchParams.get('cid');
  // P2.D: scope campaigns via account.workspaceId (Campaign has no direct
  // column). Strictly workspace-scoped — no cross-tenant read (D464).
  const accountFilter = { AND: [{ workspaceId: auth.workspaceId }, cid ? { cid } : {}] };
  const where = { account: accountFilter };
  const [items, total] = await Promise.all([
    prisma.campaign.findMany({
      where,
      take: limit, skip,
      orderBy: { lastUpdatedAt: 'desc' },
      include: { account: { select: { cid: true, accountName: true } } },
    }),
    prisma.campaign.count({ where }),
  ]);
  return NextResponse.json({ ok: true, total, limit, offset: skip, items });
}
