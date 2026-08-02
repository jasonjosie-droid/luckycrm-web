// N1 AI Key Resolver — walk the delegation chain to find an usable key for a user + provider.
//
// Ma trận cấp phát (memory [[project_lkcrm_ai_key_governance_v1]]):
//   MASTERMIND: personal key only, không cấp, không thừa hưởng.
//   OWNER/ADMIN/MANAGER (LEADER): personal + có thể cấp xuống.
//   MEDIA_BUYER/VIEWER/STAFF: chỉ dùng key được cấp (enabled=true).
//
// Resolution order for a non-MASTERMIND user:
//   1. Personal AiKey (not revoked) for the provider → use directly.
//   2. AiKeyGrant WHERE granteeId = user AND enabled AND not revoked AND aiKey not revoked AND aiKey.provider = provider
//      → pick first (order by grantedAt desc). Deleta multiple grants of same provider — first non-revoked wins.
//   3. Falls back to env-level key (backward-compat with pre-N1 wiring). MASTERMIND-only in strict mode.
//
// Strict mode (LP_AI_KEY_STRICT=true): skip step 3 for non-MASTERMIND. Force per-user keys or 403.

import { prisma } from '@/lib/db';
import { decryptKey } from './key-encryptor';
import type { AiProvider } from './providers';

export type KeyResolution = {
  key: string;                     // decrypted plaintext
  source: 'personal' | 'delegated' | 'env';
  aiKeyId: number | null;          // null when source='env'
  ownerUserId: number | null;      // null when env
  provider: AiProvider;
};

const OWNERS = new Set(['MASTERMIND', 'FOUNDER', 'OWNER', 'ADMIN', 'MANAGER', 'LEADER']);
// Note: LEADER not yet in existing role enum, but include forward-compat.

export function canOwnAiKey(role: string): boolean {
  return OWNERS.has(role);
}

export function canGrantAiKey(role: string): boolean {
  // MASTERMIND is isolated — cannot grant.
  return role === 'FOUNDER' || role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER' || role === 'LEADER';
}

function envKeyFor(provider: AiProvider): string | null {
  if (provider === 'claude') return process.env.ANTHROPIC_API_KEY || null;
  if (provider === 'gemini') return process.env.GEMINI_API_KEY || null;
  if (provider === 'openai') return process.env.OPENAI_API_KEY || null;
  return null;
}

export async function resolveKey(
  session: { userId: number; role: string },
  provider: AiProvider,
): Promise<KeyResolution> {
  // Step 1 — Personal key.
  if (canOwnAiKey(session.role)) {
    const personal = await prisma.aiKey.findFirst({
      where: { ownerUserId: session.userId, provider, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (personal) {
      return {
        key: decryptKey(personal.keyEnc),
        source: 'personal',
        aiKeyId: personal.id,
        ownerUserId: personal.ownerUserId,
        provider,
      };
    }
  }

  // MASTERMIND: chỉ personal, không grant, không env.
  if (session.role === 'MASTERMIND') {
    throw makeMissingKeyError(provider, 'MASTERMIND phải cấu hình personal key riêng — không thừa hưởng từ ai khác.');
  }

  // Step 2 — Delegated key. Find first enabled grant.
  const grant = await prisma.aiKeyGrant.findFirst({
    where: {
      granteeId: session.userId,
      enabled: true,
      revokedAt: null,
      aiKey: { revokedAt: null, provider },
    },
    include: { aiKey: true },
    orderBy: { grantedAt: 'desc' },
  });
  if (grant?.aiKey) {
    return {
      key: decryptKey(grant.aiKey.keyEnc),
      source: 'delegated',
      aiKeyId: grant.aiKey.id,
      ownerUserId: grant.aiKey.ownerUserId,
      provider,
    };
  }

  // Step 3 — env fallback (unless strict).
  const strict = process.env.LP_AI_KEY_STRICT === 'true' || process.env.LP_AI_KEY_STRICT === '1';
  if (!strict) {
    const env = envKeyFor(provider);
    if (env) {
      return { key: env, source: 'env', aiKeyId: null, ownerUserId: null, provider };
    }
  }

  throw makeMissingKeyError(provider, strict
    ? `Cấp trên chưa bật quyền dùng ${provider} (strict mode).`
    : `Chưa có personal key, chưa được cấp key, và không có env key cho ${provider}.`);
}

class MissingKeyError extends Error {
  provider: AiProvider;
  status = 403;
  code = 'AI_KEY_UNAVAILABLE';
  constructor(provider: AiProvider, message: string) {
    super(message);
    this.name = 'MissingKeyError';
    this.provider = provider;
  }
}

function makeMissingKeyError(provider: AiProvider, message: string): MissingKeyError {
  return new MissingKeyError(provider, message);
}

export { MissingKeyError };

// Record usage (call sau khi provider trả kết quả). Không throw nếu ghi log fail.
export async function recordUsage(input: {
  userId: number;
  effectiveKeyId: number | null;
  provider: AiProvider;
  endpoint: string;
  kind?: string | null;
  tokensIn?: number | null;
  tokensOut?: number | null;
  costUsd?: number | null;
  status: 'SUCCESS' | 'ERROR';
  errorMessage?: string | null;
}): Promise<void> {
  // effectiveKeyId=null (env fallback) → không insert. Audit chỉ track user-scoped keys.
  if (input.effectiveKeyId == null) return;
  try {
    await prisma.$transaction([
      prisma.aiKeyUsage.create({
        data: {
          userId: input.userId,
          effectiveKeyId: input.effectiveKeyId,
          provider: input.provider,
          endpoint: input.endpoint,
          kind: input.kind ?? null,
          tokensIn: input.tokensIn ?? null,
          tokensOut: input.tokensOut ?? null,
          costUsd: input.costUsd == null ? null : input.costUsd,
          status: input.status,
          errorMessage: input.errorMessage ?? null,
        },
      }),
      prisma.aiKey.update({
        where: { id: input.effectiveKeyId },
        data: { usageCount: { increment: 1 }, lastUsedAt: new Date() },
      }),
    ]);
  } catch {
    /* silently skip if audit fails — do not break main call */
  }
}
