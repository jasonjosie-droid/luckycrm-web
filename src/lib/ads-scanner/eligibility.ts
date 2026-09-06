// K-ADS-SCANNER-UX-EXTRACT · D358 · shared eligibility WHERE builder for extract routes.
// Extracted from /api/ads-scanner/extract-cost-estimate to avoid route-to-route import.
// Consumer: extract-cost-estimate + extract-domains.

import type { GeminiVisionModel } from '@/lib/ai/gemini-vision-pricing.d.mts';

/**
 * Q93 A · UNEXTRACTABLE is re-tryable only when a DIFFERENT model is requested.
 * Skip cache mode ignores model dedupe (re-extracts everything eligible).
 */
export function buildEligibilityWhere(input: {
  advertiserIds: string[];
  creativeIds: string[];
  model: GeminiVisionModel;
  skipCache: boolean;
}) {
  const target = {
    imageUrl: { not: null },
    format: { in: ['image', 'video'] as string[] },
    ...(input.advertiserIds.length > 0 ? { advertiserId: { in: input.advertiserIds } } : {}),
    ...(input.creativeIds.length > 0 ? { id: { in: input.creativeIds } } : {}),
  } as const;

  if (input.skipCache) return target;

  return {
    ...target,
    OR: [
      { extractedDomain: null },
      { extractedDomain: 'UNEXTRACTABLE', NOT: { domainExtractedModel: input.model } },
    ],
  };
}
