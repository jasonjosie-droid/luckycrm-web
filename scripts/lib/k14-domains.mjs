// K14 domain sets · chia sẻ giữa 3 classifier + audit union.
// Đặt tên nhất quán: `K14A_DOMAINS`, `K14B_DOMAINS`. Rổ C = complement.

export const K14A_DOMAINS = new Set([
  'page:analytics-hub',
  'page:settings',
  'page:affiliate-offers',
  'page:treasury',
  'src/lib/cockpit',
  'src/lib/treasury',
  'src/lib/sync-upsert.ts',
  'src/lib/aos-sheet',
  'src/lib/crawlers',
]);

export const K14B_DOMAINS = new Set([
  'scripts',
  'page:employees',
  'page:accounts',
  'page:strategy-matrix',
  'page:commission',
  'page:expenses',
  'page:cid-risk',
  'page:gamification',
  'page:dashboard',
  'page:reports',
  'page:security',
  'page:workspaces',
  'page:attendance',
  'page:kpi',
  'src/lib/offers',
  'src/lib/ai',
  'src/lib/alerts',
  'src/lib/dashboard',
  'src/lib/context-library',
  'src/lib/reports.ts',
  'src/lib/search.ts',
  'src/lib/widget-data.ts',
  'src/lib/rollup.ts',
  'src/lib/access.ts',
  'src/components/shell',
  'src/components/cockpit',
]);
