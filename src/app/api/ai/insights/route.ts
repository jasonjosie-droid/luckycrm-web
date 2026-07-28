import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleCidList } from '@/lib/access';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const cid = searchParams.get('cid') || undefined;
  const kind = searchParams.get('kind') || undefined;
  const cids = await visibleCidList(session);

  const items = await prisma.aiInsight.findMany({
    where: {
      cid: cid ? cid : cids ? { in: cids } : undefined,
      kind,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return NextResponse.json({ ok: true, items });
}
