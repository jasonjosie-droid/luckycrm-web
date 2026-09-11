// K-TRAFFIC-V2-α · D389 (2026-09-11) — TypeScript declarations for providers.mjs.

export declare const ENRICHMENT_PROVIDERS: readonly ['sitedata-goany'];

export type EnrichmentProviderId = (typeof ENRICHMENT_PROVIDERS)[number];

export declare function isEnrichmentProvider(v: unknown): v is EnrichmentProviderId;
