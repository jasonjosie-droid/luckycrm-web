// K-ADS-SCANNER-UX-EXTRACT · D361 · C6 preflight — probe AI key availability without decrypting.
// Modal Step 0 calls this on mount to decide whether to show config or grant-request UI.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole } from '@/lib/auth';
import { canOwnAiKey } from '@/lib/ai/key-resolver';
import type { AiProvider } from '@/lib/ai/providers';
import { PROVIDERS } from '@/lib/ai/providers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  const providerRaw = String(url.searchParams.get('provider') || '').toLowerCase();
  if (!PROVIDERS.includes(providerRaw as AiProvider)) {
    return NextResponse.json({ ok: false, error: 'invalid-provider' }, { status: 400 });
  }
  const provider = providerRaw as AiProvider;

  // 1) personal key (effective workspace role, aligned with existing /api/ai/keys POST)
  const eff = await getEffectiveRole(session);
  // D458 (Block 2b): elevated's real effective role (FOUNDER) drives ownership —
  // no synthetic 'SYSTEM'. Elevated-only powers gate via requireElevated elsewhere.
  const effectiveRoleForOwn = eff.wsRole ?? '';
  // D368 · surface canOwn on every response so the client can pick between the
  // STAFF request-grant flow and the LEADER+ install-personal-key flow without
  // trusting a self-reported role or piggy-backing a new session fetch.
  const canOwn = canOwnAiKey(effectiveRoleForOwn);
  if (canOwn) {
    const personal = await prisma.aiKey.findFirst({
      where: { ownerUserId: session.sub, provider, revokedAt: null },
      select: { id: true },
    });
    if (personal) {
      return NextResponse.json({
        ok: true,
        available: true,
        source: 'personal',
        keyId: personal.id,
        canOwn,
      });
    }
  }

  // 2) delegated
  const grant = await prisma.aiKeyGrant.findFirst({
    where: {
      granteeId: session.sub,
      enabled: true,
      revokedAt: null,
      aiKey: { revokedAt: null, provider },
    },
    include: {
      aiKey: { select: { id: true } },
      granter: { select: { id: true, name: true } },
    },
    orderBy: { grantedAt: 'desc' },
  });
  if (grant?.aiKey) {
    return NextResponse.json({
      ok: true,
      available: true,
      source: 'delegated',
      keyId: grant.aiKey.id,
      granter: grant.granter,
      canOwn,
    });
  }

  // 3) env fallback (only if not strict)
  const strict = process.env.LP_AI_KEY_STRICT === 'true' || process.env.LP_AI_KEY_STRICT === '1';
  if (!strict) {
    const env = envKey(provider);
    if (env) return NextResponse.json({ ok: true, available: true, source: 'env', keyId: null, canOwn });
  }

  // Not available — surface whether a PENDING request exists so the UI can render
  // the "Đã yêu cầu (chờ Leader duyệt)" disabled state (D361 · C6).
  const pending = await prisma.aiKeyRequest.findFirst({
    where: { requesterId: session.sub, provider, status: 'PENDING' },
    select: { id: true, createdAt: true },
  });

  return NextResponse.json({
    ok: true,
    available: false,
    source: null,
    keyId: null,
    pendingRequest: pending,
    canOwn,
  });
}

function envKey(p: AiProvider): string | null {
  if (p === 'claude') return process.env.ANTHROPIC_API_KEY || null;
  if (p === 'gemini') return process.env.GEMINI_API_KEY || null;
  if (p === 'openai') return process.env.OPENAI_API_KEY || null;
  return null;
}
