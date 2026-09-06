export type GeminiVisionModel = 'gemini-2.5-flash-lite' | 'gemini-2.5-flash' | 'gemini-2.0-flash' | 'gemini-2.5-pro';
export const PRICING_PER_1M: Readonly<Record<GeminiVisionModel, Readonly<{ input: number; output: number }>>>;
export const IMG_TOKENS_ESTIMATE: number;
export const OUTPUT_TOKENS_ESTIMATE: number;
export function estimateCost(input: { count: number; model: GeminiVisionModel; imgTokens?: number; outputTokens?: number }): number;
export function isGeminiVisionModel(v: unknown): v is GeminiVisionModel;
