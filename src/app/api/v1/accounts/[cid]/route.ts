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
      assignedEmployee: { select: { name: true } }, loginEmail: { select: { loginEmail: true } },
    },
  });
  if (!account) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  // P2.D: reject if CID not in caller's workspace — cross-tenant isolation is
  // absolute (D464). 404 (not 403) is deliberate: revealing another tenant's
  // CID existence is itself a leak (D465 keeps 404 for cross-tenant gates).
  if (account.workspaceId !== auth.workspaceId) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true, account });
}
