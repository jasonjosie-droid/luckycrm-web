// Model pricing (USD per 1M tokens) — approximate reference cho cost estimator UI.
// PRE-PROD DISCLAIMER: bảng giá đôi khi thay đổi bởi provider; hiển thị "tham khảo" cho user.
// TODO(user-confirm): Jason confirm Claude Fable/Opus pricing để chỉnh chính xác.

export type ProviderName = 'gemini' | 'openai' | 'claude';

export type ModelPrice = { provider: ProviderName; in: number; out: number };

export const MODEL_PRICING: Record<string, ModelPrice> = {
  'gemini-2.5-flash':          { provider: 'gemini', in: 0.30, out: 2.50 },
  'gemini-2.5-flash-lite':     { provider: 'gemini', in: 0.10, out: 0.40 },
  'gpt-4o-mini':               { provider: 'openai', in: 0.15, out: 0.60 },
  'gpt-4.1-mini':              { provider: 'openai', in: 0.40, out: 1.60 },
  'gpt-4.1-nano':              { provider: 'openai', in: 0.10, out: 0.40 },
  // Claude — placeholder giá; Jason confirm để chính xác
  'claude-haiku-4-5-20251001': { provider: 'claude', in: 1.00, out: 5.00 },
  'claude-sonnet-5':           { provider: 'claude', in: 3.00, out: 15.00 },
  'claude-opus-5':             { provider: 'claude', in: 15.00, out: 75.00 },
  'claude-fable-5':            { provider: 'claude', in: 0.80, out: 4.00 },
};

// Per-domain token footprint estimate: system + user prompt in, RSA asset JSON out.
const EST_TOKENS_IN = 950;
const EST_TOKENS_OUT = 850;

export function providerFor(model: string): ProviderName {
  return MODEL_PRICING[model]?.provider
    || (model.startsWith('gemini') ? 'gemini' : model.startsWith('claude') ? 'claude' : 'openai');
}

// Estimate USD cost cho `count` domain × model × mode ("sync" | "batch").
// Gemini batch ≈ 50% giá sync. OpenAI/Claude batch không giảm giá qua public API => giữ full price.
export function estimateCost(count: number, model: string, mode: 'sync' | 'batch' = 'sync'): number | null {
  const p = MODEL_PRICING[model];
  if (!p || !count) return null;
  const factor = mode === 'batch' && p.provider === 'gemini' ? 0.5 : 1;
  return count * ((EST_TOKENS_IN / 1e6) * p.in + (EST_TOKENS_OUT / 1e6) * p.out) * factor;
}
