import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { matchAllCampaigns } from '@/lib/offer-matcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// POST /api/offers/rematch
// Body: { workspaceId?: number, rematchAll?: boolean }
// Runs auto-match across all campaigns. Preserves manual matches unless rematchAll.
export async function POST(req: Request) {
  const s = await checkApiRole('MANAGER');
  if (s instanceof Response) return s;

  const body = await req.json().catch(() => ({}));
  const workspaceId = body?.workspaceId != null ? Number(body.workspaceId) : null;
  const rematchAll = body?.rematchAll === true;

  const result = await matchAllCampaigns({ workspaceId, rematchAll });
  return NextResponse.json({ ok: true, ...result });
}
