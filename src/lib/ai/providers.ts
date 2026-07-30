import type { InsightKind, AccountContext } from './prompts';
import type { InsightResult, AiCallMeta } from './claude';
import { generateInsightWithClaude } from './claude';
import { generateInsightWithGemini } from './gemini';
import { generateInsightWithOpenAI } from './openai';

export type AiProvider = 'claude' | 'gemini' | 'openai';

export const PROVIDERS: AiProvider[] = ['claude', 'gemini', 'openai'];

export const PROVIDER_MODELS: Record<AiProvider, string[]> = {
  claude: [
    'claude-opus-4-8',
    'claude-opus-4-7',
    'claude-sonnet-5',
    'claude-haiku-4-5-20251001',
  ],
  gemini: [
    'gemini-3',
    'gemini-2.5-pro',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ],
  openai: [
    'gpt-5',
    'gpt-4o',
    'gpt-4o-mini',
    'gpt-4-turbo',
  ],
};

export function providerAvailable(p: AiProvider): boolean {
  if (p === 'claude') return !!process.env.ANTHROPIC_API_KEY;
  if (p === 'gemini') return !!process.env.GEMINI_API_KEY;
  if (p === 'openai') return !!process.env.OPENAI_API_KEY;
  return false;
}

export function availableProviders(): AiProvider[] {
  return PROVIDERS.filter(providerAvailable);
}

// Unified insight generation dispatch — pick provider explicitly or auto-fallback.
//
// v2 (N1 2026-07-30): opts.session enables N1 AI Key Governance resolver.
//   - Resolved key threads through provider call as override.
//   - Audit trail written to AiKeyUsage table (best-effort, non-blocking).
//   - Backward-compat: when session omitted, providers fall back to env keys (legacy).
export async function generateInsight(
  kind: InsightKind,
  ctx: AccountContext,
  opts: {
    provider?: AiProvider;
    session?: { userId: number; role: string };
    endpoint?: string;
  } = {},
): Promise<{ insight: InsightResult; meta: AiCallMeta }> {
  const explicit = opts.provider;
  // Pick the provider we'll use (respect explicit, else prefer claude → gemini → openai).
  const chosen: AiProvider | null = explicit
    ?? (providerAvailableFor('claude', opts.session) ? 'claude'
        : providerAvailableFor('gemini', opts.session) ? 'gemini'
        : providerAvailableFor('openai', opts.session) ? 'openai'
        : null);
  if (!chosen) throw new Error('no-ai-provider-configured');

  // Resolve key when session is provided (N1 mode).
  let apiKey: string | undefined;
  let effectiveKeyId: number | null = null;
  if (opts.session) {
    const { resolveKey } = await import('./key-resolver');
    const res = await resolveKey(opts.session, chosen);
    apiKey = res.key;
    effectiveKeyId = res.aiKeyId;
  }

  // Dispatch.
  let out: { insight: InsightResult; meta: AiCallMeta };
  try {
    if (chosen === 'claude') out = await generateInsightWithClaude(kind, ctx, apiKey);
    else if (chosen === 'gemini') out = await generateInsightWithGemini(kind, ctx, apiKey);
    else out = await generateInsightWithOpenAI(kind, ctx, apiKey);
  } catch (err) {
    if (opts.session && effectiveKeyId != null) {
      const { recordUsage } = await import('./key-resolver');
      await recordUsage({
        userId: opts.session.userId,
        effectiveKeyId,
        provider: chosen,
        endpoint: opts.endpoint || 'unknown',
        kind: String(kind),
        status: 'ERROR',
        errorMessage: String((err as Error)?.message || err).slice(0, 500),
      });
    }
    throw err;
  }

  // Record success.
  if (opts.session && effectiveKeyId != null) {
    const { recordUsage } = await import('./key-resolver');
    await recordUsage({
      userId: opts.session.userId,
      effectiveKeyId,
      provider: chosen,
      endpoint: opts.endpoint || 'unknown',
      kind: String(kind),
      tokensIn: out.meta.tokensIn,
      tokensOut: out.meta.tokensOut,
      status: 'SUCCESS',
    });
  }

  return out;
}

// v2 helper: availability check when a session is provided — a provider is "available" if a key
// can be resolved (personal, delegated, or env fallback). Delegated check requires DB, so this
// synchronous helper only checks env availability; the resolver does the full check inline.
function providerAvailableFor(p: AiProvider, session?: { userId: number; role: string }): boolean {
  // Without session (legacy path): env-only.
  if (!session) return providerAvailable(p);
  // With session: assume delegated/personal might resolve. Return true; resolver will 403 later
  // if truly nothing is available.
  return true;
}
