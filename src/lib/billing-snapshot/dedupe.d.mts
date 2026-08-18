// TS type sidecar cho dedupe.mjs. Canonical logic ở .mjs (tests Node ESM
// không bundle TS — xem header dedupe.mjs). `.d.mts` cho phép TS import dù
// `tsconfig.json` để `allowJs: false` (khuôn giống pick-prev.d.mts,
// formulas.d.mts, rate-math.d.mts).

export const BUSINESS_FIELDS: readonly string[];
export const EXCLUDED_FIELDS: readonly string[];

export interface NetCostNativeInput {
  spendTotal: number | null;
  otherCost?: number | null;
  adjustmentTotal: number | null;
  feesTotal: number | null;
}

export function computeNetCostNative(native: NetCostNativeInput): number | null;

export function sameBusinessValues(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): boolean;

export function pickIncomingBusinessValues(
  accountData: Record<string, unknown>,
  netCostNative: number | null,
): Record<string, unknown>;

export function isMoneyBearing(snapshot: Record<string, unknown>): boolean;

export function chooseSnapshotsToKeep<
  S extends { id: number; capturedAt: Date } & Record<string, unknown>,
>(snapshotsAsc: readonly S[]): Set<number>;
