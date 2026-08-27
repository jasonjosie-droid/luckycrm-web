import 'server-only';
// P6 Treasury — Public entrypoint SERVER-ONLY.
// D275 · ARCH §5 · Cửa client-safe ở `./client.ts` (chỉ hàm thuần).
// Server consumers: import { fundRepo, expenseRepo, ..., cashFlowSummary } from '@/lib/treasury';

export * from './types';
export { fundRepo, profitSplitRepo, expenseRepo, topupRepo, cardRepo, assignmentRepo } from './repo';
export { cashFlowSummary } from './service';
export { rateOfMonth, adsCostVnd, adsCostForPeriod, computeRateMatrix, type AccountType, type RateMatrixRow } from './rate';
// K5b · V1 · Hàm thuần Ads Cost theo kỳ (luật 8d · 8e). CẢ HAI bề mặt
// (/expenses nhóm ② + widget P&L Fund) đi qua `adsCostForPeriod`, hàm này
// tự gọi lớp thuần bên dưới — consumer chỉ tiêu thụ orchestrator, không tự nhân.
export { sumAdsCostForPeriod, monthsInRangeInclusive } from './ads-cost-period.mjs';
export type { CidMonthRow, AdsCostPeriodResult, PeriodMonthBucket, PeriodAccountTypeBucket } from './ads-cost-period.mjs';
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
// D142 · HF-FUND-KPI-VND helper thuần (luật 8d · 8e).
export { amountToVnd, topupSourceToVnd, computeFundKpiVnd } from './fund-kpi-vnd.mjs';
export type { FundKpiVndInput, FundKpiVndResult } from './fund-kpi-vnd.mjs';
// K9a · V2 · Phương trình đóng 8 số hạng (D32 · §K.2) — helper thuần.
export { computeReconciliation, sumCustodyByKind, sumFeeVnd, pickLatestPerCustody } from './custody-reconciliation.mjs';
export type { ReconciliationInput, ReconciliationResult, CustodyByKindResult, CustodyPickResult } from './custody-reconciliation.mjs';
