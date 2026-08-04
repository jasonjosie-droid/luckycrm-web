// Analytics Hub · Phase A · client-side URL params parse helpers.
// D30 · deep-link scope + FIX-P6 · no redirect_to (SSRF avoidance).
//
// The canonical schema (whitelist per tab) lives in
// src/lib/analytics/deep-link-schema.ts. This module is a thin client
// wrapper that reads URLSearchParams and returns typed slices per tab.
// Server RSC pages call parseDeepLink() equivalent from the schema
// module (pure) — no duplication.
//
// KEEP THIS FILE PURE (no React imports). It's consumed by both server
// and client. See RULE-3 · reveal filter still hoisted at page.tsx level.

import { getTabSchema, parseDeepLink, type TabSlug } from '@/lib/analytics/deep-link-schema';

export type DeepLinkResult<S extends TabSlug> = ReturnType<typeof parseDeepLink<S>>;

/** Read window.location.search on client. Returns typed slice per tab. */
export function readDeepLink<S extends TabSlug>(tab: S): DeepLinkResult<S> {
  const search = typeof window === 'undefined' ? '' : window.location.search;
  return parseDeepLink(tab, new URLSearchParams(search));
}

/** Build a URL query string from a slice; drops keys with undefined values. */
export function buildQueryString(params: Record<string, string | number | undefined>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}

export { getTabSchema, parseDeepLink };
export type { TabSlug };
