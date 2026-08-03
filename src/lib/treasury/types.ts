// P6 Treasury — Module contracts (types.ts).
// Public interfaces for the module — consumers should import from here, not from prisma directly.

export type Money = {
  amount: number;
  currency: string;
  usd?: number | null;
  rateUsd?: number | null;
};

export type FundContributionInput = {
  date: string;                    // "YYYY-MM-DD"
  amount: number;
  currency?: string;               // default 'VND'
  contributor: string;
  rateUsd?: number | null;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

export type ExpenseInput = {
  date: string;
  category: string;
  description: string;
  amount: number;
  currency?: string;
  amountUsd?: number | null;
  rateUsd?: number | null;
  paidBy: string;
  affiliateOfferId?: number | null;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

export type CampaignTopupInput = {
  date: string;
  affiliateOfferId: number;
  cid?: string | null;
  accountType?: string;
  amount: number;
  currency?: string;
  amountUsd?: number | null;
  rateUsd?: number | null;
  feeAmount?: number | null;
  status?: string;
  fundContributionId?: number | null;
  paidBy?: string | null;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

export type PrepaidCardInput = {
  label: string;
  bin?: string | null;
  last4?: string | null;
  numberPlain?: string | null;     // will be encrypted before storage
  expiry?: string | null;
  cvcPlain?: string | null;        // will be encrypted before storage — see PCI warning
  brand?: string | null;
  status?: string;
  note?: string | null;
  workspaceId?: number | null;
  createdById?: number | null;
};

export type CardAssignmentInput = {
  cardId: number;
  employeeId: number;
  note?: string | null;
};

export type CashFlowSummary = {
  totalContributionsUsd: number;
  totalExpensesUsd: number;
  totalTopupsUsd: number;
  totalCommissionsUsd: number;    // pulled from CommissionEntry
  netBalanceUsd: number;
  byMonth: Array<{ month: string; contributionsUsd: number; expensesUsd: number; topupsUsd: number }>;
  currencyBreakdown: Record<string, { contributions: number; expenses: number; topups: number }>;
  // H3 (2026-08-03): currencies whose commission entries could not be converted
  // because Wise rate lookup failed. Non-empty → UI should surface a warning so
  // users know some commission income is missing from totalCommissionsUsd.
  commissionRatesMissing: string[];
};
