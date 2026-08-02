import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireApiKey } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ cid: string }> }) {
  const auth = await requireApiKey(req, 'accounts:read');
  if (auth instanceof Response) return auth;
  const { cid } = await params;
  const account = await prisma.googleAdsAccount.findUnique({
    where: { cid },
    include: {
      campaigns: { orderBy: { cost: 'desc' }, take: 50 },
      billingSnapshots: { orderBy: { capturedAt: 'desc' }, take: 12 },
      project: true, assignedEmployee: { select: { name: true } }, loginEmail: { select: { loginEmail: true } },
    },
  });
  if (!account) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  // P2.D: reject if CID not in caller's workspace (unless MASTERMIND-owned key).
  if (!auth.isMastermind && account.workspaceId !== auth.workspaceId) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, account });
}
