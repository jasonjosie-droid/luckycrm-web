import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleAccountsFilter } from '@/lib/access';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim();
  const status = searchParams.get('status');
  // P2: apply workspace + role visibility filter.
  const visibility = await visibleAccountsFilter(session);
  const accounts = await prisma.googleAdsAccount.findMany({
    where: {
      AND: [
        visibility,
        q ? { OR: [{ cid: { contains: q } }, { accountName: { contains: q } }] } : {},
        status ? { computedStatus: status } : {},
      ],
    },
    include: {
      loginEmail: { select: { loginEmail: true } },
      project: { select: { name: true, code: true } },
      assignedEmployee: { select: { name: true } },
      _count: { select: { campaigns: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  return NextResponse.json({ ok: true, items: accounts });
}
