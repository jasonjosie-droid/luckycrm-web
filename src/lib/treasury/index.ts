// P6 Treasury — Public entrypoint.
// Consumers: import { fundRepo, expenseRepo, ..., cashFlowSummary } from '@/lib/treasury';

export * from './types';
export { fundRepo, profitSplitRepo, expenseRepo, topupRepo, cardRepo, assignmentRepo } from './repo';
export { cashFlowSummary } from './service';
export { rateOfMonth, adsCostVnd, computeRateMatrix, type AccountType, type RateMatrixRow } from './rate';
// K4 · FUND v2 helper thuần (luật 8d · 8e). UI + test import chung.
export { sumHoldingsByUser, holdingVndForUser } from './fund-holdings.mjs';
export type { ContributionRow, ProfitSplitRow, HoldingBreakdown, HoldingsResult } from './fund-holdings.mjs';
