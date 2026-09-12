// K-TRAFFIC-V2-β · D386 · EnrichmentProviderKey CRUD (mirror D361 AiKey).
// GET: list personal keys (mask value via keyPreview) + delegated keys received.
// POST: create a new personal key. Role must allow ownership (canOwnEnrichmentKey).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole } from '@/lib/auth';
import { encryptKey, keyPreview } from '@/lib/enrichment/key-encryptor';
import { canOwnEnrichmentKey } from '@/lib/enrichment/key-resolver';
import { ENRICHMENT_PROVIDERS } from '@/lib/enrichment/providers.mjs';
import type { EnrichmentProvider } from '@/lib/enrichment/providers.d.mts';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  const [personal, received] = await Promise.all([
    prisma.enrichmentProviderKey.findMany({
      where: { ownerUserId: session.sub, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.enrichmentProviderKeyGrant.findMany({
      where: { granteeId: session.sub, revokedAt: null, enrichmentProviderKey: { revokedAt: null } },
      include: {
        enrichmentProviderKey: { select: { id: true, provider: true, label: true, ownerUserId: true } },
        granter: { select: { id: true, name: true, email: true } },
      },
      orderBy: { grantedAt: 'desc' },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    personal: personal.map((k) => ({
      id: k.id,
      provider: k.provider,
      label: k.label,
      scope: k.scope,
      preview: keyPreview(k.keyEnc),
      lastUsedAt: k.lastUsedAt,
      usageCount: k.usageCount,
      createdAt: k.createdAt,
    })),
    received: received.map((g) => ({
      grantId: g.id,
      enrichmentProviderKeyId: g.enrichmentProviderKey.id,
      provider: g.enrichmentProviderKey.provider,
      label: g.enrichmentProviderKey.label,
      enabled: g.enabled,
      granter: g.granter,
      grantedAt: g.grantedAt,
    })),
  });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!canOwnEnrichmentKey((await getEffectiveRole(session)).wsRole ?? '')) {
    return NextResponse.json({ ok: false, error: 'Role không được phép sở hữu personal enrichment key.' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const provider = String(body?.provider || '').toLowerCase() as EnrichmentProvider;
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  const label = typeof body?.label === 'string' ? body.label.trim() : '';
  const scope = body?.scope === 'personal' ? 'personal' : 'delegatable';
  if (!ENRICHMENT_PROVIDERS.includes(provider)) {
    return NextResponse.json({ ok: false, error: 'invalid-provider' }, { status: 400 });
  }
  if (!key || !label) {
    return NextResponse.json({ ok: false, error: 'key + label required' }, { status: 400 });
  }
  if (key.length < 8) {
    return NextResponse.json({ ok: false, error: 'key too short' }, { status: 400 });
  }
  const keyEnc = encryptKey(key);
  const created = await prisma.enrichmentProviderKey.create({
    data: {
      ownerUserId: session.sub,
      provider,
      keyEnc,
      label: label.slice(0, 80),
      scope,
    },
  });
  return NextResponse.json({
    ok: true,
    id: created.id,
    provider: created.provider,
    label: created.label,
    scope: created.scope,
    preview: keyPreview(created.keyEnc),
    createdAt: created.createdAt,
  });
}
