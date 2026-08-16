// P6 Treasury — Public entrypoint.
// Consumers: import { fundRepo, expenseRepo, ..., cashFlowSummary } from '@/lib/treasury';

export * from './types';
export { fundRepo, profitSplitRepo, expenseRepo, topupRepo, cardRepo, assignmentRepo } from './repo';
export { cashFlowSummary } from './service';
export { rateOfMonth, adsCostVnd, computeRateMatrix, type AccountType, type RateMatrixRow } from './rate';
// K4 · FUND v2 helper thuần (luật 8d · 8e). UI + test import chung.
export { sumHoldingsByUser, holdingVndForUser } from './fund-holdings.mjs';
export type { ContributionRow, ProfitSplitRow, PersonalAdvanceRow, HoldingBreakdown, HoldingsResult } from './fund-holdings.mjs';
// K4b · FUND UI/UX helper thuần (D116 · luật 8d · 8e). Còn giữ = Quỹ Giữ − Đã rút.
export { sumStillHoldingByUser } from './fund-still-holding.mjs';
export type {
  WithdrawalRow,
  FounderRef,
  StillHoldingBreakdown,
  StillHoldingResult,
} from './fund-still-holding.mjs';
