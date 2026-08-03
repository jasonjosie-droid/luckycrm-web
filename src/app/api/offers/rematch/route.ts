import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { matchAllCampaigns } from '@/lib/offer-matcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// POST /api/offers/rematch
// Body: { rematchAll?: boolean }
// Runs auto-match across all campaigns. Preserves manual matches unless rematchAll.
// audit-wave-1 F-08: workspaceId derived from session, NEVER from body (was leak).
export async function POST(req: Request) {
  const s = await checkApiRole('MANAGER');
  if (s instanceof Response) return s;

  const body = await req.json().catch(() => ({}));
  const rematchAll = body?.rematchAll === true;
  const ws = await scopeWorkspaceId(s);
  const workspaceId = ws ?? null;  // undefined (SYSTEM) → all workspaces; else scoped

  const result = await matchAllCampaigns({ workspaceId, rematchAll });
  return NextResponse.json({ ok: true, ...result });
}
