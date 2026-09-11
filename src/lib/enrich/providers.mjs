// K-TRAFFIC-V2-α · D389 (2026-09-11) — EnrichmentProvider whitelist ĐÓNG.
//
// Sidecar .mjs + .d.mts (ARCH §5 luật 8e KHÔNG có .ts trùng basename cùng thư mục).
// Cross-domain: β resolveEnrichmentKey + γ dropdown UI + α registry cùng consume.
//
// Đóng: thêm/xoá provider = quyết định sản phẩm (cần D-record mới + SUPERSEDES D389),
// KHÔNG phải thao tác dọn dẹp.
//
// α ship 1 giá trị: 'sitedata-goany'. K-TRAFFIC-V3 (future) có thể mint D-record mới
// thêm 'similarweb-official' hoặc 'semrush'.

/** @type {readonly string[]} */
export const ENRICHMENT_PROVIDERS = Object.freeze(['sitedata-goany']);

/** @type {Set<string>} */
const PROVIDER_SET = new Set(ENRICHMENT_PROVIDERS);

/** @param {unknown} v */
export function isEnrichmentProvider(v) {
  return typeof v === 'string' && PROVIDER_SET.has(v);
}
