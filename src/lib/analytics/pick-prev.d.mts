// TS type sidecar cho pick-prev.mjs. Canonical logic ở .mjs (lý do: tests Node
// ESM không bundle TS — xem header pick-prev.mjs). `.d.mts` cho phép TS import
// dù `tsconfig.json` để `allowJs: false` (khuôn giống formulas.d.mts).

export function pickLatestBefore<S extends { capturedAt: Date }>(
  snapshots: readonly S[],
  from: Date,
  read: (s: S) => number | null | undefined,
): number | null;
