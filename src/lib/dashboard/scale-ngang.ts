// Dashboard V1 · Phase A · Scale-ngang refCode parser
// project-cockpit Phase A (2026-08-09) — mở rộng theo DATA_CONTRACT §3.
//
// Extract refCode from Campaign.finalUrls (final ad URL).
// Used by:
//   - scripts/backfill-refcode.mjs (one-shot backfill on migration)
//   - scripts/backfill-affiliate-offer-id.mjs (đọc để suy CID→ref)
//   - src/lib/rollup.ts (lazy backfill inside rollup tick)
// Feeds Campaign.derivedRefCode → W11 Top Projects detail-mode grouping.

// 11 variants supported (Jason 2026-08-04 + 2026-08-09 · priority top→bottom).
// Priority = thứ tự trả về khi nhiều tham số cùng có mặt.
//
//   Hạng 1 (query params) — chính xác cao, ghi tại nguồn của network:
//     1.  ?ref=CODE            (most common · goaffpro/generic)
//     2.  ?refCode=CODE        (camelCase alt · generic)
//     3.  ?aff=CODE            (affiliate short · generic)
//     4.  ?a_aid=CODE          (Post Affiliate Pro convention)
//     5.  ?via=CODE            (Rewardful · rw.js paramNames default)
//     6.  ?sca_ref=CODE        (Uppromote convention)
//     7.  ?fpr=CODE            (FirstPromoter / Tolt)
//     8.  ?ps_partner_key=CODE (PartnerStack)
//     9.  ?irclickid=CODE      (Impact)
//     10. ?utm_source=CODE     (analytics fallback — rất loose)
//
//   Hạng 2 (path segments):
//     11. /ref/CODE hoặc /r/CODE
//
//   Hạng 3 (heuristic · CHỈ dùng qua `parseRefCodeWithHeuristic`):
//     Param LẠ (không nằm trong 10 tên trên) có giá trị TRÙNG với một
//     AffiliateOffer.refCode ĐÃ BIẾT CỦA CHÍNH DOMAIN ĐÓ → nhận.
//     Yêu cầu domain context (`knownRefsForDomain`) — parser thuần cấp 1-2
//     KHÔNG dùng heuristic (giữ deterministic cho unit test + rollup lazy).

// Query param names checked in priority order.
export const REF_PARAM_KEYS = [
  'ref',
  'refCode',
  'aff',
  'a_aid',
  'via',
  'sca_ref',
  'fpr',
  'ps_partner_key',
  'irclickid',
  'utm_source',
] as const;

// Set (lowercase) — dùng cho heuristic loại trừ param đã cover ở hạng 1.
const REF_PARAM_KEYS_LOWER = new Set(REF_PARAM_KEYS.map((k) => k.toLowerCase()));

// Path patterns — first capture group is refCode.
const PATH_PATTERNS: readonly RegExp[] = [
  /\/ref\/([^\/\?#]+)/i,
  /\/r\/([^\/\?#]+)/i,
];

// PostgreSQL VARCHAR(64) — enforced at DB layer; also truncate here for consistency.
export const REF_CODE_MAX_LENGTH = 64;

/**
 * Parse refCode from a URL string. Returns first matching variant per priority.
 * Case-insensitive query param match (URL params are case-sensitive per RFC 3986
 * but affiliates in the wild write `?REF=...` and `?ref=...` interchangeably).
 * Values longer than {@link REF_CODE_MAX_LENGTH} are truncated (not rejected).
 *
 * @returns refCode string, or `null` if URL invalid or no variant matched.
 *
 * @example
 *   parseRefCode('https://shop.com/p?ref=jason01')         // 'jason01'
 *   parseRefCode('https://shop.com/p?via=jason01')         // 'jason01' (Rewardful)
 *   parseRefCode('https://shop.com/p?sca_ref=jason01')     // 'jason01' (Uppromote)
 *   parseRefCode('https://shop.com/ref/jason01')           // 'jason01' (path)
 *   parseRefCode('https://shop.com/p?ref=x&utm_source=y')  // 'x' (ref > utm_source)
 *   parseRefCode('https://shop.com/p')                     // null
 *   parseRefCode('not-a-url')                              // null
 *   parseRefCode(null)                                     // null
 */
export function parseRefCode(input: string | null | undefined): string | null {
  const parsed = parseUrl(input);
  if (!parsed) return null;
  return parseRefCodeFromUrl(parsed);
}

/**
 * Heuristic-enabled parser (hạng 3 · DATA_CONTRACT §3).
 *
 * Ưu tiên đủ hạng 1 → hạng 2 → hạng 3.
 * Hạng 3 CHỈ nhận khi:
 *   - có param LẠ (không thuộc {@link REF_PARAM_KEYS}) trên URL
 *   - giá trị của nó nằm trong `knownRefsForDomain` (case-insensitive)
 *
 * `knownRefsForDomain` phải là refCode ĐÃ BIẾT CỦA CHÍNH DOMAIN của URL
 * (không phải toàn bộ workspace) — người gọi có trách nhiệm resolve domain
 * → refCode set trước khi truyền vào.
 *
 * @param input   URL raw
 * @param knownRefsForDomain  Iterable/Set các refCode đã biết cho domain của URL
 */
export function parseRefCodeWithHeuristic(
  input: string | null | undefined,
  knownRefsForDomain: Iterable<string> | null | undefined,
): string | null {
  const url = parseUrl(input);
  if (!url) return null;

  const direct = parseRefCodeFromUrl(url);
  if (direct) return direct;

  if (!knownRefsForDomain) return null;
  const knownLower = new Set<string>();
  for (const k of knownRefsForDomain) {
    if (k && typeof k === 'string') knownLower.add(k.toLowerCase());
  }
  if (knownLower.size === 0) return null;

  for (const [k, v] of url.searchParams) {
    if (!v) continue;
    if (REF_PARAM_KEYS_LOWER.has(k.toLowerCase())) continue;
    const trimmed = v.trim();
    if (!trimmed) continue;
    if (knownLower.has(trimmed.toLowerCase())) return truncate(trimmed);
  }
  return null;
}

function parseUrl(input: string | null | undefined): URL | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed);
  } catch {
    return null;
  }
}

function parseRefCodeFromUrl(url: URL): string | null {
  // Case-insensitive param key lookup — build lowercase map once.
  const paramLower = new Map<string, string>();
  for (const [k, v] of url.searchParams) {
    paramLower.set(k.toLowerCase(), v);
  }

  // Hạng 1: query params (priority 1-10).
  for (const key of REF_PARAM_KEYS) {
    const v = paramLower.get(key.toLowerCase());
    if (v && v.trim()) return truncate(v.trim());
  }

  // Hạng 2: path segments (priority 11).
  for (const re of PATH_PATTERNS) {
    const m = url.pathname.match(re);
    if (m && m[1] && m[1].trim()) return truncate(m[1].trim());
  }

  return null;
}

function truncate(v: string): string {
  return v.length > REF_CODE_MAX_LENGTH ? v.slice(0, REF_CODE_MAX_LENGTH) : v;
}

/**
 * Batch-friendly variant: given an array of {id, finalUrls}, return
 * {id, refCode} pairs where refCode is non-null. Useful for backfill scripts.
 *
 * Note: Campaign schema has `finalUrls` (plural, String?) — treated as a single
 * URL. If comma/newline-separated in the future, split before calling.
 */
export function parseRefCodesBatch<T extends { id: number; finalUrls?: string | null }>(
  rows: readonly T[],
): Array<{ id: number; refCode: string }> {
  const out: Array<{ id: number; refCode: string }> = [];
  for (const r of rows) {
    const rc = parseRefCode(r.finalUrls);
    if (rc) out.push({ id: r.id, refCode: rc });
  }
  return out;
}
