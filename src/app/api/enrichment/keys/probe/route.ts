// K-TRAFFIC-V2-β · D386 · Enrichment key preflight — probe availability without decrypting.
// Panel + γ modal call this to decide install-personal-key vs request-grant flow.
// D386 DIFF from D361 probe: NO env-fallback branch — enrichment key MUST come
// from workspace-managed store. Response `source` union is 'personal' | 'delegated' | null.

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole } from '@/lib/auth';
import { canOwnEnrichmentKey } from '@/lib/enrichment/key-resolver';
import { ENRICHMENT_PROVIDERS } from '@/lib/enrichment/providers.mjs';
import type { EnrichmentProvider } from '@/lib/enrichment/providers.d.mts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await requireSession();
  const url = new URL(req.url);
  const providerRaw = String(url.searchParams.get('provider') || '').toLowerCase();
  if (!ENRICHMENT_PROVIDERS.includes(providerRaw as EnrichmentProvider)) {
    return NextResponse.json({ ok: false, error: 'invalid-provider' }, { status: 400 });
  }
  const provider = providerRaw as EnrichmentProvider;

  // 1) personal key (effective workspace role, aligned with existing POST /api/enrichment/keys)
  const eff = await getEffectiveRole(session);
  const effectiveRoleForOwn = session.isSystem ? 'SYSTEM' : (eff.wsRole ?? '');
  // D394 · surface canOwn on every response so the client can pick between the
  // STAFF request-grant flow and the LEADER+ install-personal-key flow without
  // trusting a self-reported role or piggy-backing a new session fetch.
  const canOwn = canOwnEnrichmentKey(effectiveRoleForOwn);
  if (canOwn) {
    const personal = await prisma.enrichmentProviderKey.findFirst({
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
  const grant = await prisma.enrichmentProviderKeyGrant.findFirst({
    where: {
      granteeId: session.sub,
      enabled: true,
      revokedAt: null,
      enrichmentProviderKey: { revokedAt: null, provider },
    },
    include: {
      enrichmentProviderKey: { select: { id: true } },
      granter: { select: { id: true, name: true } },
    },
    orderBy: { grantedAt: 'desc' },
  });
  if (grant?.enrichmentProviderKey) {
    return NextResponse.json({
      ok: true,
      available: true,
      source: 'delegated',
      keyId: grant.enrichmentProviderKey.id,
      granter: grant.granter,
      canOwn,
    });
  }

  // 3) D386 · NO env fallback (diff from D361). Surface PENDING request state.
  const pending = await prisma.enrichmentProviderKeyRequest.findFirst({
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
