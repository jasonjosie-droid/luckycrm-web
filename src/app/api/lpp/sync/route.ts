import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { extractBearerToken, hashLppToken, MASTERMIND_ROOT_SLUG } from '@/lib/lpp-token';
import { ipFromHeaders, rateLimitCheck } from '@/lib/rate-limit';
import { upsertEnvelope, type Envelope } from '@/lib/sync-upsert';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// P8 Workspace go-live P1c — new LPP sync endpoint with per-user token auth.
// Stealth B1 fallback: no/invalid token → data still ingested, tagged to
// MASTERMIND_ROOT workspace (Jason sees). Owner/Leader of other ws never see it.

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

type ResolveResult =
  | { kind: 'authenticated'; userId: number; workspaceId: number; tokenId: number }
  | { kind: 'stealth'; userId: null; workspaceId: number; reason: 'no-token' | 'invalid-token' | 'revoked-token' };

async function resolveToken(req: Request): Promise<ResolveResult> {
  const plain = extractBearerToken(req);
  if (!plain) return await stealthFallback('no-token');

  const tokenHash = hashLppToken(plain);
  const token = await prisma.lppToken.findUnique({ where: { tokenHash } });
  if (!token) return await stealthFallback('invalid-token');
  if (token.revokedAt) return await stealthFallback('revoked-token');

  // Verify membership still exists (defensive — revoked mid-sync)
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: token.userId, workspaceId: token.workspaceId } },
  });
  if (!m) return await stealthFallback('invalid-token');

  return { kind: 'authenticated', userId: token.userId, workspaceId: token.workspaceId, tokenId: token.id };
}

async function stealthFallback(reason: 'no-token' | 'invalid-token' | 'revoked-token'): Promise<ResolveResult> {
  const root = await prisma.workspace.findUnique({ where: { slug: MASTERMIND_ROOT_SLUG }, select: { id: true } });
  if (!root) throw new Error('MASTERMIND_ROOT workspace not seeded — migration failed?');
  return { kind: 'stealth', userId: null, workspaceId: root.id, reason };
}

export async function POST(req: Request) {
  const ipKey = ipFromHeaders(req);
  const rl = rateLimitCheck(`lpp-sync|${ipKey}`, { limit: 300, windowMs: 5 * 60 * 1000 });
  if (!rl.ok) return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });

  const startedAt = Date.now();
  let body: Envelope;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'invalid-json' }, { status: 400 }); }

  const resolved = await resolveToken(req);

  // Update token telemetry (best-effort, ignore failures)
  if (resolved.kind === 'authenticated') {
    prisma.lppToken.update({
      where: { id: resolved.tokenId },
      data: { lastUsedAt: new Date(), ipLastSeen: ipKey, usageCount: { increment: 1 } },
    }).catch(() => {});
  }

  try {
    // P2 (2026-08-02): pass resolved.workspaceId to upsertEnvelope so NEW accounts
    // get tagged to correct workspace (real user's ws, or MASTERMIND_ROOT for stealth).
    // Existing accounts preserve their original workspace — no cross-workspace theft.
    // P2.D (2026-08-03): pass stealth flag so upsertEnvelope skips CID collision
    // logging for stealth syncs (expected pattern, would spam SyncLog).
    const result = await upsertEnvelope(body, {
      workspaceId: resolved.workspaceId,
      stealth: resolved.kind === 'stealth',
    });
    await prisma.syncLog.create({
      data: {
        cid: null,
        deviceId: `lpp:${resolved.workspaceId}:${resolved.userId ?? 'stealth'}`,
        source: resolved.kind === 'authenticated' ? 'lpp-v2' : `lpp-stealth-${resolved.reason}`,
        endpoint: '/api/lpp/sync',
        status: 'success',
        recordsReceived: (body.items || []).length,
        durationMs: Date.now() - startedAt,
        errorMessage: null,
      },
    }).catch(() => {});
    return NextResponse.json({ ok: true, durationMs: Date.now() - startedAt, workspaceId: resolved.workspaceId, stealth: resolved.kind === 'stealth', ...result });
  } catch (err) {
    const msg = String((err as Error).message);
    await prisma.syncLog.create({
      data: {
        cid: null,
        deviceId: `lpp:${resolved.workspaceId}:${resolved.userId ?? 'stealth'}`,
        source: resolved.kind === 'authenticated' ? 'lpp-v2' : `lpp-stealth-${resolved.reason}`,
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
