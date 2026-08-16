// K4b · sidecar type declarations cho fund-still-holding.mjs (luật 8d).
// TS import chung — cấm mirror lại nội dung sang .ts (LUẬT MẸ).

import type { ContributionRow, ProfitSplitRow } from './fund-holdings.mjs';

export type WithdrawalRow = {
  paidBy: string;
  amount: string | number;
  currency?: string;
};

export type FounderRef = {
  id: number;
  name: string;
};

export type StillHoldingBreakdown = {
  contributionsVnd: number;
  profitCapitalVnd: number;
  quyGiuVnd: number;      // D69 · D114f — nguyên vẹn
  withdrawnVnd: number;
  conGiuVnd: number;      // D116 — MỚI
};

export type StillHoldingResult = {
  byUser: Map<number | null, StillHoldingBreakdown>;
  nonVndByCurrency: Record<string, number>;
  nonVndWithdrawnByCurrency: Record<string, number>;
};

export function sumStillHoldingByUser(input?: {
  contributions?: ContributionRow[];
  profitSplits?: ProfitSplitRow[];
  withdrawals?: WithdrawalRow[];
  founders?: FounderRef[];
}): StillHoldingResult;
