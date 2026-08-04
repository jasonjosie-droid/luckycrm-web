// Dashboard V1 · Phase A · Scale-ngang refCode parser
// Extract refCode from Campaign.finalUrls (final ad URL).
// Used by:
//   - scripts/backfill-refcode.mjs (one-shot backfill on migration)
//   - src/lib/rollup.ts (lazy backfill inside rollup tick)
// Feeds Campaign.derivedRefCode → W11 Top Projects detail-mode grouping.

// 6 variants supported (Jason 2026-08-04 approve · priority top→bottom):
//   1. ?ref=CODE          (most common)
//   2. ?refCode=CODE      (camelCase alt)
//   3. ?aff=CODE          (affiliate short)
//   4. ?a_aid=CODE        (Post Affiliate Pro convention)
//   5. ?utm_source=CODE   (analytics fallback)
//   6. path /ref/CODE or /r/CODE (segment-based)

// Query param names checked in priority order.
const REF_PARAM_KEYS = ['ref', 'refCode', 'aff', 'a_aid', 'utm_source'] as const;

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
 *   parseRefCode('https://shop.com/p?REF=jason01')         // 'jason01' (case-insensitive)
 *   parseRefCode('https://shop.com/ref/jason01')           // 'jason01' (path)
 *   parseRefCode('https://shop.com/p?utm_source=fb&ref=x') // 'x' (ref > utm_source)
 *   parseRefCode('https://shop.com/p')                     // null
 *   parseRefCode('not-a-url')                              // null
 *   parseRefCode(null)                                     // null
 */
export function parseRefCode(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  // Case-insensitive param key lookup — build lowercase map once.
  const paramLower = new Map<string, string>();
  for (const [k, v] of url.searchParams) {
    paramLower.set(k.toLowerCase(), v);
  }

  // Priority 1-5: query params.
  for (const key of REF_PARAM_KEYS) {
    const v = paramLower.get(key.toLowerCase());
    if (v && v.trim()) return truncate(v.trim());
  }

  // Priority 6: path segments.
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
