import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolveLppToken, getMastermindRootWorkspaceId, touchLppTokenTelemetry } from '@/lib/lpp-auth';
import { ipFromHeaders, rateLimitCheck } from '@/lib/rate-limit';
import { upsertEnvelope, type Envelope } from '@/lib/sync-upsert';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// P8 Workspace go-live P1c — LPP sync endpoint with per-user token auth.
// Stealth B1 fallback: no/invalid token → data still ingested, tagged to
// MASTERMIND_ROOT workspace (Jason sees). Owner/Leader of other ws never see it.
// P1e.2 (2026-08-03): refactored to use shared resolveLppToken helper.

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

export async function POST(req: Request) {
  const ipKey = ipFromHeaders(req);
  const rl = rateLimitCheck(`lpp-sync|${ipKey}`, { limit: 300, windowMs: 5 * 60 * 1000 });
  if (!rl.ok) return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });

  const startedAt = Date.now();
  let body: Envelope;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 }); }

  const lpp = await resolveLppToken(req);
  const stealth = !lpp.authenticated;
  const workspaceId = lpp.authenticated ? lpp.workspaceId : await getMastermindRootWorkspaceId();
  const userIdTag: number | 'stealth' = lpp.authenticated ? lpp.userId : 'stealth';
  // P-R3: tag CREATE-only ownerUserId for authenticated syncs (stealth → undefined,
  // account stays owner-less in MASTERMIND_ROOT until a real token claims the CID).
  const ownerUserId: number | undefined = lpp.authenticated ? lpp.userId : undefined;
  const sourceTag = lpp.authenticated ? 'lpp-v2' : `lpp-stealth-${lpp.reason}`;
  if (lpp.authenticated) touchLppTokenTelemetry(lpp.tokenId, ipKey);

  try {
    const result = await upsertEnvelope(body, { workspaceId, ownerUserId, stealth });
    await prisma.syncLog.create({
      data: {
        cid: null,
        deviceId: `lpp:${workspaceId}:${userIdTag}`,
        source: sourceTag,
        endpoint: '/api/lpp/sync',
        status: 'success',
        recordsReceived: (body.items || []).length,
        durationMs: Date.now() - startedAt,
        errorMessage: null,
      },
    }).catch(() => {});
    return NextResponse.json({ ok: true, durationMs: Date.now() - startedAt, workspaceId, stealth, ...result });
  } catch (err) {
    const msg = String((err as Error).message);
    await prisma.syncLog.create({
      data: {
        cid: null,
        deviceId: `lpp:${workspaceId}:${userIdTag}`,
        source: sourceTag,
        endpoint: '/api/lpp/sync',
        status: 'error',
        recordsReceived: 0,
        durationMs: Date.now() - startedAt,
        errorMessage: msg.slice(0, 500),
      },
    }).catch(() => {});
    return NextResponse.json({ ok: false, error: msg }, { status: 400 });
  }
}
