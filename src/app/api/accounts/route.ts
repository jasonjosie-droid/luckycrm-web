import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  await requireSession();
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim();
  const status = searchParams.get('status');
  const accounts = await prisma.googleAdsAccount.findMany({
    where: {
      AND: [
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
