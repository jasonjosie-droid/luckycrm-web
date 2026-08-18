// D142 · HF-FUND-KPI-VND · typings cho fund-kpi-vnd.mjs.
// Khuôn theo `fund-still-holding.d.mts` (K4b) · `ads-cost-period.d.mts` (K5b).

export declare function amountToVnd(
  amount: number,
  currency: string,
  rateUsd: number | string | null | undefined,
): number | null;

export declare function topupSourceToVnd(
  amountSource: number | string | null | undefined,
  rateVndPerUnit: number | string | null | undefined,
): number | null;

export type FundKpiVndInput = {
  contributions: ReadonlyArray<{
    amount: number | string;
    currency: string;
    rateUsd?: number | string | null;
  }>;
  expenses: ReadonlyArray<{
    amount: number | string;
    currency: string;
    rateUsd?: number | string | null;
  }>;
  topups: ReadonlyArray<{
    amountSource?: number | string | null;
    rateVndPerUnit?: number | string | null;
  }>;
  commissions: ReadonlyArray<{
    grossAmount: number | string;
    currency: string;
  }>;
};

export type FundKpiVndResult = {
  totalContributionsVnd: number;
  totalExpensesVnd: number;
  totalTopupsVnd: number;
  totalCommissionsVnd: number;
  netBalanceVnd: number;
  contributionsNonVndByCurrency: Record<string, number>;
  expensesNonVndByCurrency: Record<string, number>;
  topupsMissingVndRateCount: number;
  commissionsNonVndByCurrency: Record<string, number>;
};

export declare function computeFundKpiVnd(input: FundKpiVndInput): FundKpiVndResult;
