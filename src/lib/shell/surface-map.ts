// src/lib/shell/surface-map.ts
// K-DS DS-4 lo A - Path beta' - R3a - shell-driven data-surface application.
//
// SOURCE: plans/20260829-lkcrm-v2/_survey/ds4-route-surface.ndjson (68 rows - 26 read - 8 mixed - 34 data).
// This file is a MANUAL SYNC of that ndjson at cook time. Drift between the two is a stale-sync bug.
// Future lo: build-time regen script (or move ndjson into src/lib/ with a loader).
//
// Preserves 3 MASTER-ca-9 overrides verbatim:
//   /affiliate-offers/new -> read - /employees -> data - /management -> mixed
//
// DashChrome imports surfaceForRoute() and applies data-surface={value} to .lp-shell wrapper;
// ds-layers.css :266-267 selectors [data-surface="X"] .lp-main__inner match via ancestor path.

export type Surface = 'read' | 'mixed' | 'data';

export const SURFACE_MAP: Record<string, Surface> = {
  "/": "read",
  "/accounts": "data",
  "/accounts/[cid]": "data",
  "/ads-scanner": "data",
  "/affiliate-offers": "data",
  "/affiliate-offers/[id]": "mixed",
  "/affiliate-offers/new": "read",
  "/affiliate-programs": "data",
  "/alerts": "data",
  "/analytics-hub": "read",
  "/analytics-hub/ai": "mixed",
  "/analytics-hub/commission": "data",
  "/analytics-hub/expense": "data",
  "/analytics-hub/net-profit": "mixed",
  "/analytics-hub/top-projects": "data",
  "/analytics-hub/total-ads": "data",
  "/analytics-hub/total-pay": "data",
  "/api-keys": "data",
  "/attendance": "data",
  "/audit-log": "data",
  "/backups": "data",
  "/campaigns/bulk-generator": "data",
  "/cid-risk": "data",
  "/commission": "data",
  "/dashboard": "mixed",
  "/departments": "mixed",
  "/devices": "data",
  "/employees": "data",
  "/employees/activity": "data",
  "/employees/leaderboard": "data",
  "/employees/tasks": "data",
  "/expenses": "data",
  "/extension-guide": "read",
  "/gamification": "mixed",
  "/help/money": "read",
  "/import": "read",
  "/invite/[code]": "read",
  "/kpi": "data",
  "/limbo": "read",
  "/login": "read",
  "/management": "mixed",
  "/notifications": "read",
  "/onboarding/create-workspace": "read",
  "/payroll": "data",
  "/profile-review": "read",
  "/reports": "data",
  "/security": "mixed",
  "/settings": "read",
  "/settings/catalog": "read",
  "/settings/crawler-tokens": "read",
  "/settings/debug-playbook": "read",
  "/settings/discovery-schedule": "read",
  "/settings/feature-access": "read",
  "/settings/founder-powers": "read",
  "/settings/identity-reveal": "read",
  "/settings/mail-resources": "read",
  "/settings/pandora": "read",
  "/settings/permissions": "read",
  "/signup": "read",
  "/spy-hub": "data",
  "/telegram": "read",
  "/traffic-analysis": "data",
  "/treasury/fund": "data",
  "/treasury/reconciliation": "data",
  "/users": "data",
  "/verify": "read",
  "/webhooks": "data",
  "/workspaces": "data",
};

// ---------------------------------------------------------------------------
// Dynamic-route matcher - pattern-longest-match.
// Next.js [name] segments (currently 3 patterns: /accounts/[cid] - /affiliate-offers/[id] - /invite/[code])
// are converted to regex once at module load. Literal lookups fast-path via LITERAL_ENTRIES.
// PATTERN_ENTRIES intentionally unordered (3 - no overlap risk). If pattern count grows or overlapping
// patterns appear (e.g., /a/[x] vs /a/[x]/[y]), sort by segment count descending before use.
// ---------------------------------------------------------------------------

function patternToRegex(pattern: string): RegExp {
  const rx = pattern.replace(/[.+?^${}()|\\]/g, '\\$&').replace(/\[[^\]]+\]/g, '[^/]+');
  return new RegExp('^' + rx + '$');
}

const LITERAL_ENTRIES: Record<string, Surface> = {};
const PATTERN_ENTRIES: Array<{ rx: RegExp; surface: Surface }> = [];
for (const [route, surface] of Object.entries(SURFACE_MAP)) {
  if (route.includes('[')) {
    PATTERN_ENTRIES.push({ rx: patternToRegex(route), surface });
  } else {
    LITERAL_ENTRIES[route] = surface;
  }
}

/** Look up surface for a pathname. Literal match first, then pattern match, then default "mixed". */
export function surfaceForRoute(pathname: string): Surface {
  const literal = LITERAL_ENTRIES[pathname];
  if (literal) return literal;
  for (const p of PATTERN_ENTRIES) {
    if (p.rx.test(pathname)) return p.surface;
  }
  return 'mixed';
}
