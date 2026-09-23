// TS type sidecar cho workspace-visibility.mjs. Canonical logic ở .mjs (lý do:
// tests Node ESM không bundle TS — xem header workspace-visibility.mjs).
// `.d.mts` cho phép TS import dù `tsconfig.json` để `allowJs: false` (khuôn
// giống pick-prev.d.mts, formulas.d.mts, rate-math.d.mts).

export function isWorkspaceVisible(
  slug: string,
  opts: { isElevated: boolean; hiddenSlug: string },
): boolean;

export function filterVisibleWorkspaces<T>(
  items: readonly T[],
  getSlug: (item: T) => string,
  opts: { isElevated: boolean; hiddenSlug: string },
): T[];
