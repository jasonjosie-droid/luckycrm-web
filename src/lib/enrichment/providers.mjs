// K-TRAFFIC-V2-β · D389 · Enrichment provider whitelist enum (D309 sidecar).
//
// Enum đóng cross-domain — LKCRM chỉ hỗ trợ 'sitedata-goany' (Jason Q7 phán
// 2026-09-11). Thêm provider mới ⇒ D-record SUPERSEDES D389 + append 1
// chuỗi vào ENRICHMENT_PROVIDERS array. KHÔNG sửa consumer.
//
// Luật 8e (D309 · ARCHITECTURE_CONTRACT §5): cùng thư mục KHÔNG được có
// providers.ts. Chỉ .mjs + .d.mts sidecar — bundler resolve `./providers`
// khác `tsc` nếu có cả hai (bẫy runtime `TypeError: … is not a function`).
//
// Boundary vs α: α ship `src/lib/enrich/providers.mjs` (short path · pipeline
// whitelist). β ship path riêng `src/lib/enrichment/providers.mjs` — hai file
// độc lập, cùng nội dung nhưng khác module (γ nhập từ đúng namespace).

export const ENRICHMENT_PROVIDERS = /** @type {const} */ (['sitedata-goany']);

export function isEnrichmentProvider(v) {
  return ENRICHMENT_PROVIDERS.includes(v);
}
