// POST /api/lpp/sync/deep-sync — ingest deep-sync entity data. Migrated from
// /api/extension/sync/deep-sync (P1e.2 2026-08-03). Auth: LppToken Bearer,
// MANDATORY — an untokened/invalid write is rejected 401 (D459/D464 · Block 2a).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resolveLppToken, touchLppTokenTelemetry } from '@/lib/lpp-auth';
import { ipFromHeaders, rateLimitCheck } from '@/lib/rate-limit';
import { ingestDeepSync, type DeepSyncEnvelope } from '@/lib/deep-sync-ingest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

export async function POST(req: Request) {
  const ipKey = ipFromHeaders(req);
  const rl = rateLimitCheck(`lpp-deep-sync|${ipKey}`, { limit: 100, windowMs: 5 * 60 * 1000 });
  if (!rl.ok) return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });

  const startedAt = Date.now();
  const lpp = await resolveLppToken(req);
  // D459/D464 (Block 2a · de-stealth): untokened/invalid LPP write → 401.
  if (!lpp.authenticated) {
    return NextResponse.json({ ok: false, error: 'unauthorized', reason: lpp.reason }, { status: 401 });
  }
  const opaque = false;
  const workspaceId = lpp.workspaceId;
  touchLppTokenTelemetry(lpp.tokenId, ipKey);

  let body: DeepSyncEnvelope;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 });
  }
  if (!body || !Array.isArray(body.items)) {
    return NextResponse.json({ ok: false, error: 'invalid-envelope: items[] required' }, { status: 400 });
  }
  try {
    const result = await ingestDeepSync(prisma, body);
    await prisma.syncLog.create({
      data: {
        deviceId: `lpp-deep:${workspaceId}:${lpp.authenticated ? lpp.userId : 'opaque'}`,
        source: opaque ? `lpp-deep-opaque-${lpp.authenticated ? '' : (lpp as { reason: string }).reason}` : 'lpp-deep-v2',
        endpoint: '/api/lpp/sync/deep-sync',
        status: 'success',
        recordsReceived: body.items.length,
        durationMs: Date.now() - startedAt,
        errorMessage: null,
      },
    }).catch(() => {});
    return NextResponse.json({
      ok: true,
      durationMs: Date.now() - startedAt,
      workspaceId,
      opaque,
      ...result,
    });
  } catch (err) {
    const msg = String((err as Error).message);
    await prisma.syncLog.create({
      data: {
        deviceId: `lpp-deep:${workspaceId}:${lpp.authenticated ? lpp.userId : 'opaque'}`,
        source: opaque ? `lpp-deep-opaque-${lpp.authenticated ? '' : (lpp as { reason: string }).reason}` : 'lpp-deep-v2',
        endpoint: '/api/lpp/sync/deep-sync',
        status: 'error',
        recordsReceived: 0,
        durationMs: Date.now() - startedAt,
        errorMessage: msg.slice(0, 500),
      },
    }).catch(() => {});
    return NextResponse.json({
      ok: false,
      error: msg,
      durationMs: Date.now() - startedAt,
    }, { status: 500 });
  }
}
