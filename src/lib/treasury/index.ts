// P6 Treasury — Public entrypoint.
// Consumers: import { fundRepo, expenseRepo, ..., cashFlowSummary } from '@/lib/treasury';

export * from './types';
export { fundRepo, expenseRepo, topupRepo, cardRepo, assignmentRepo } from './repo';
export { cashFlowSummary } from './service';
export { rateOfMonth, adsCostVnd, computeRateMatrix, type AccountType, type RateMatrixRow } from './rate';
