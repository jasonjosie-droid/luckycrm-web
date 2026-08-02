// P7 (2026-08-02) · POST /api/extension/sync/deep-sync
// Ingest 9 deep-sync entity domains per CID from LPP extension Tier 3 3B Deep.
// Same auth pattern as /api/extension/sync/google-ads (checkDeviceToken).

import { NextResponse } from 'next/server';
import { checkDeviceToken } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { ingestDeepSync, type DeepSyncEnvelope } from '@/lib/deep-sync-ingest';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: Request) {
  if (!checkDeviceToken(req)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  const startedAt = Date.now();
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
    return NextResponse.json({
      ok: true,
      durationMs: Date.now() - startedAt,
      ...result,
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      error: String((err as Error).message),
      durationMs: Date.now() - startedAt,
    }, { status: 500 });
  }
}
