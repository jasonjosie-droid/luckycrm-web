// K-ADS-SCANNER-UX-EXTRACT · D358 · H1 sidecar — Gemini Vision pricing per 1M token.
// Move away from per-call fixed rate; caller computes cost = count × (imgTokens×input + outputTokens×output) / 1_000_000.
// Post-call: read data.usageMetadata to write actual costUsd into AiKeyUsage.
// Luật 8e: KHÔNG có gemini-vision-pricing.ts cùng thư mục.

export const PRICING_PER_1M = Object.freeze({
  'gemini-2.5-flash-lite': Object.freeze({ input: 0.10, output: 0.40 }),
  'gemini-2.5-flash':      Object.freeze({ input: 0.30, output: 2.50 }),
  'gemini-2.0-flash':      Object.freeze({ input: 0.10, output: 0.40 }),
  'gemini-2.5-pro':        Object.freeze({ input: 1.25, output: 10.00 }),
});

export const IMG_TOKENS_ESTIMATE = 300;   // per creative (256-1290 empirical range)
export const OUTPUT_TOKENS_ESTIMATE = 32; // domain string cap

// Hỏng-đóng: model không nhận diện ⇒ throw (không silent 0-cost lọt qua).
export function estimateCost({ count, model, imgTokens = IMG_TOKENS_ESTIMATE, outputTokens = OUTPUT_TOKENS_ESTIMATE }) {
  const p = PRICING_PER_1M[model];
  if (!p) throw new Error(`estimateCost: unknown model "${model}"`);
  if (!Number.isFinite(count) || count < 0) throw new Error(`estimateCost: invalid count "${count}"`);
  const inputCost = (count * imgTokens * p.input) / 1_000_000;
  const outputCost = (count * outputTokens * p.output) / 1_000_000;
  return inputCost + outputCost;
}

export function isGeminiVisionModel(v) {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(PRICING_PER_1M, v);
}
