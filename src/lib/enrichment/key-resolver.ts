// K-TRAFFIC-V2-β · D386 · Enrichment Provider Key Resolver — walk delegation chain.
//
// Mirror D361 AiKey shape byte-for-byte, DIFF vs D361:
//   - NO env fallback (D386 tighter default): enrichment key MUST come from
//     workspace-managed store — no ENRICHMENT_* env-level GoAnyAPI key.
//     Rotation + audit require explicit per-workspace record.
//   - Usage columns creditsSpent/remainingAfter instead of tokensIn/tokensOut
//     (GoAnyAPI is credit-based · GOANYAPI.md §4.5).
//
// Resolution order for a non-SYSTEM user:
//   1. Personal EnrichmentProviderKey (not revoked) for the provider → decrypt + return.
//   2. EnrichmentProviderKeyGrant WHERE granteeId = user AND enabled AND not revoked
//      AND enrichmentProviderKey not revoked AND enrichmentProviderKey.provider = provider
//      → pick first (order by grantedAt desc).
//   3. NO env fallback (unlike AiKey · D386 diff from D361) — throws MissingEnrichmentKeyError.
//
// SYSTEM: personal key only · KHÔNG cấp · không thừa hưởng (bất biến cách ly).

import { prisma } from '@/lib/db';
import { decryptKey } from './key-encryptor';
import type { EnrichmentProvider } from './providers.d.mts';
// K-TRAFFIC-V2-β · policy sidecar — 2 hàm THUẦN, test hành vi chạy trên hàng thật.
// TS import xuyên `.mjs` OK dù tsconfig `allowJs: false` (nhờ .d.mts sidecar).
import { canOwnEnrichmentKey, canGrantEnrichmentKey } from './key-resolver-policy.mjs';
export { canOwnEnrichmentKey, canGrantEnrichmentKey };

export type EnrichmentKeyResolution = {
  key: string;                     // decrypted plaintext
  source: 'personal' | 'delegated';
  enrichmentProviderKeyId: number; // never null · D386 no-env-fallback
  ownerUserId: number;
  provider: EnrichmentProvider;
};

export async function resolveEnrichmentKey(
  session: { userId: number; role: string },
  provider: EnrichmentProvider,
): Promise<EnrichmentKeyResolution> {
  // Step 1 — Personal key.
  if (canOwnEnrichmentKey(session.role)) {
    const personal = await prisma.enrichmentProviderKey.findFirst({
      where: { ownerUserId: session.userId, provider, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (personal) {
      return {
        key: decryptKey(personal.keyEnc),
        source: 'personal',
        enrichmentProviderKeyId: personal.id,
        ownerUserId: personal.ownerUserId,
        provider,
      };
    }
  }

  // SYSTEM: chỉ personal, không grant, không env.
  if (session.role === 'SYSTEM') {
    throw makeMissingEnrichmentKeyError(provider, 'SYSTEM phải cấu hình personal key riêng — không thừa hưởng từ ai khác.');
  }

  // Step 2 — Delegated key. Find first enabled grant.
  const grant = await prisma.enrichmentProviderKeyGrant.findFirst({
    where: {
      granteeId: session.userId,
      enabled: true,
      revokedAt: null,
      enrichmentProviderKey: { revokedAt: null, provider },
    },
    include: { enrichmentProviderKey: true },
    orderBy: { grantedAt: 'desc' },
  });
  if (grant?.enrichmentProviderKey) {
    return {
      key: decryptKey(grant.enrichmentProviderKey.keyEnc),
      source: 'delegated',
      enrichmentProviderKeyId: grant.enrichmentProviderKey.id,
      ownerUserId: grant.enrichmentProviderKey.ownerUserId,
      provider,
    };
  }

  // Step 3 — NO env fallback (D386 diff from D361).
  throw makeMissingEnrichmentKeyError(provider,
    `Chưa có personal enrichment key và chưa được cấp key cho ${provider}. Yêu cầu Leader/Founder duyệt tại /settings/enrichment-providers.`);
}

class MissingEnrichmentKeyError extends Error {
  provider: EnrichmentProvider;
  status = 403;
  code = 'ENRICHMENT_KEY_UNAVAILABLE';
  constructor(provider: EnrichmentProvider, message: string) {
    super(message);
    this.name = 'MissingEnrichmentKeyError';
    this.provider = provider;
  }
}

function makeMissingEnrichmentKeyError(provider: EnrichmentProvider, message: string): MissingEnrichmentKeyError {
  return new MissingEnrichmentKeyError(provider, message);
}

export { MissingEnrichmentKeyError };

// Record usage (call sau khi provider trả kết quả). Không throw nếu ghi log fail.
// D386 delta: creditsSpent/remainingAfter thay tokensIn/tokensOut.
export async function recordEnrichmentUsage(input: {
  userId: number;
  effectiveKeyId: number | null;
  provider: EnrichmentProvider;
  endpoint: string;
  kind?: string | null;
  creditsSpent?: number | null;
  remainingAfter?: number | null;
  status: 'SUCCESS' | 'ERROR';
  errorMessage?: string | null;
}): Promise<void> {
  if (input.effectiveKeyId == null) return;
  try {
    await prisma.$transaction([
      prisma.enrichmentProviderKeyUsage.create({
        data: {
          userId: input.userId,
          effectiveKeyId: input.effectiveKeyId,
          provider: input.provider,
          endpoint: input.endpoint,
          kind: input.kind ?? null,
          creditsSpent: input.creditsSpent ?? null,
          remainingAfter: input.remainingAfter ?? null,
          status: input.status,
          errorMessage: input.errorMessage ?? null,
        },
      }),
      prisma.enrichmentProviderKey.update({
        where: { id: input.effectiveKeyId },
        data: { usageCount: { increment: 1 }, lastUsedAt: new Date() },
      }),
    ]);
  } catch {
    /* silently skip if audit fails — do not break main call */
  }
}
