export const ENRICHMENT_PROVIDERS: readonly ['sitedata-goany'];
export type EnrichmentProvider = typeof ENRICHMENT_PROVIDERS[number];
export function isEnrichmentProvider(v: string): v is EnrichmentProvider;
