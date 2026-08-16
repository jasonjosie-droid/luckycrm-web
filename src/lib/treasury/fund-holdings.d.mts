// K4 · sidecar type declarations cho fund-holdings.mjs (luật 8d).
// TS import chung — cấm mirror lại nội dung sang .ts (LUẬT MẸ).

export type ContributionRow = {
  contributorUserId: number | null;
  amount: string | number;
  currency?: string;
};

export type ProfitSplitRow = {
  contributorUserId: number;
  amount: string | number;
  toCapital: boolean;
};

export type HoldingBreakdown = {
  vnd: number;
  contributionsVnd: number;
  profitCapitalVnd: number;
};

export type HoldingsResult = {
  byUser: Map<number | null, HoldingBreakdown>;
  nonVndByCurrency: Record<string, number>;
};

export function sumHoldingsByUser(input?: {
  contributions?: ContributionRow[];
  profitSplits?: ProfitSplitRow[];
}): HoldingsResult;

export function holdingVndForUser(
  input: { contributions: ContributionRow[]; profitSplits: ProfitSplitRow[] },
  userId: number | null,
): number;
