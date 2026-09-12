// K-TRAFFIC-V2-α · D385 (2026-09-11) — Provider registry (nhà chung ARCH §5 open-closed).
// Thêm provider mới = tạo file providers/<name>.ts + append 1 dòng dưới đây.
// KHÔNG sửa consumer (pipeline · route) khi mở rộng.
// Whitelist đóng ở providers.mjs sidecar (D309).

import type { TrafficProvider } from './provider';
import { sitedataGoany } from './providers/sitedata-goany';
import { ENRICHMENT_PROVIDERS, isEnrichmentProvider, type EnrichmentProviderId } from './providers.mjs';

const REGISTRY: Readonly<Record<EnrichmentProviderId, TrafficProvider>> = Object.freeze({
  'sitedata-goany': sitedataGoany,
});

export function getProvider(id: string): TrafficProvider {
  if (!isEnrichmentProvider(id)) {
    throw new Error(`unknown-provider:${id}`);
  }
  const p = REGISTRY[id];
  if (!p) {
    throw new Error(`registry-mismatch:${id}`);
  }
  return p;
}

export function listProviderIds(): readonly EnrichmentProviderId[] {
  return ENRICHMENT_PROVIDERS;
}

export { ENRICHMENT_PROVIDERS };
export type { EnrichmentProviderId };
