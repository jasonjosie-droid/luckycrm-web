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
export async function generateInsight(
  kind: InsightKind,
  ctx: AccountContext,
  opts: { provider?: AiProvider } = {},
): Promise<{ insight: InsightResult; meta: AiCallMeta }> {
  const p = opts.provider;
  if (p === 'claude') return generateInsightWithClaude(kind, ctx);
  if (p === 'gemini') return generateInsightWithGemini(kind, ctx);
  if (p === 'openai') return generateInsightWithOpenAI(kind, ctx);

  // Auto: first available in preference order (claude → gemini → openai)
  if (providerAvailable('claude')) return generateInsightWithClaude(kind, ctx);
  if (providerAvailable('gemini')) return generateInsightWithGemini(kind, ctx);
  if (providerAvailable('openai')) return generateInsightWithOpenAI(kind, ctx);
  throw new Error('no-ai-provider-configured');
}
