// Dashboard v1 Phase B · payload shape (DATA_CONTRACT §3).
// Widget slug map: hero(w5,w6) · sub(w2,w3,w5,w9) · w8_monthlyPL · w13_expense
// · side(tasks,cidRisk,newProjects,teamActivity) · w10_gateway · w15_alerts
// · w11_topProjects · w17_strategyMatrix. See mockup_M11_v2.html for layout.

import type { Timeframe, TimeframeRange } from './timeframe';
import type { ViewMode } from '../view-mode';

export type DashboardRole = 'SYSTEM' | 'FOUNDER' | 'LEADER' | 'MEMBER';
export type DashboardCurrencyMode = 'native' | 'usd';

export type GatewayBucket = 'PAYPAL' | 'WISE' | 'PAYONEER' | 'CRYPTO' | 'UNKNOWN';
export type AlertBucket = 'critical' | 'warning' | 'info';

export type TopProjectsMode = 'AGGREGATE_DOMAIN' | 'DETAIL_REF';

export type HeroW6 = {
  commissionUsd: number;
  roi1Avg: number;
  delta30dPct: number;
  byGateway: Record<GatewayBucket, number>;
};

// Empty-state signal for widgets that render USD aggregates. When these
// counts are > 0 while the corresponding USD sum is 0, the UI knows to
// render a "some entries non-USD, see detail page" chip rather than a
// bare "$0" that reads like a bug. Payload feature-debt from Phase B:
// CommissionEntry/Expense have no per-row USD conversion, so non-USD
// rows contribute 0 to the aggregate. Fix planned for Dashboard v1.5.
export type DataHealth = {
  commissionEntriesTotal: number;
  commissionEntriesNonUsd: number;
  expenseEntriesTotal: number;
  expenseEntriesNonUsd: number;
};

export type HeroW5 = {
  netProfitUsd: number;
  marginPct: number;
  delta30dUsd: number;
  breakdown: {
    commissionUsd: number;
    totalPayUsd: number;
    gatewayFeeUsd: number;
    opCostUsd: number;
  };
};

export type SubTiles = {
  w5: { netProfitUsd: number; marginPct: number };
  w3: { totalPayUsd: number; delta30dPct: number; source: 'PO_CARDS' | 'INVOICE' | 'MIXED' };
  w2: { totalAdsUsd: number; delta30dPct: number; activeCid: number };
  w9: {
    budgetEffPct: number;
    optBudgetUsd: number;
    totalAdsUsd: number;
  };
};

export type MonthlyPLRow = {
  month: string; // 'YYYY-MM'
  netProfitUsd: number;
  commissionUsd: number;
  totalPayUsd: number;
  taxFeeUsd: number;
  opCostUsd: number;
};

export type ExpenseChip = { category: string; usd: number; ratio: number };

export type ExpenseBlock = {
  totalUsd: number;
  periodStart: string;
  periodEnd: string;
  byCategory: ExpenseChip[];
};

export type SideTask = {
  id: number;
  title: string;
  priority: 'HIGH' | 'MED' | 'LOW';
  assigneeName: string;
  dueAt: string | null;
  done: boolean;
};

export type CidRiskRow = {
  cid: string;
  loginEmail: string;
  currency: string;
  balanceNative: number;
  balanceUsd: number | null;
  status: string;
  reason: string;
};

export type NewProjectRow = {
  id: string;
  source: 'UPPROMOTE' | 'GOAFFPRO' | 'REWARDFUL' | string;
  offerName: string;
  landingDomain: string;
  payoutModel: string;
  payoutAmount: number | null;
  currency: string | null;
  discoveredAt: string;
};

export type TeamActivityRow = {
  employeeName: string;
  action: string;
  targetLabel: string;
  amountUsd?: number | null;
  at: string;
};

export type SideBlock = {
  tasks: SideTask[];
  cidRisk: CidRiskRow[];
  newProjects: NewProjectRow[];
  teamActivity: TeamActivityRow[];
};

export type GatewaySplitRow = {
  gateway: GatewayBucket;
  grossUsd: number;
  feeUsd: number;
  netUsd: number;
  count: number;
  sharePct: number;
};

export type AlertSummary = {
  critical: number;
  warning: number;
  info: number;
  topThree: Array<{ cid?: string; message: string; severity: AlertBucket }>;
};

export type TopProjectRow = {
  key: string;
  landingDomain: string;
  refCodes: string[];
  refCode?: string;
  totalPayUsd: number;
  totalAdsUsd: number;
  commissionUsd: number;
  roi1: number;
  pnlUsd: number;
};

export type TopProjectsBlock = {
  mode: TopProjectsMode;
  rows: TopProjectRow[];
};

export type StrategyMatrixBlock = {
  rows: string[];
  cols: string[];
  cells: number[][];
  winners: Array<{ strategy: string; audience: string; roi: number; rank: 1 | 2 | 3 }>;
  dataAvailability: {
    totalCampaignsWithProfile: number;
    profileFilledRatio: number;
    lowDataWarning: boolean;
  };
} | null; // null when MEMBER role (D17) — widget hidden

export type DashboardV1Payload = {
  workspaceId: number | null;
  workspaceName: string;
  timeframe: Timeframe;
  timeframeRange: TimeframeRange;
  role: DashboardRole;
  viewMode: ViewMode;
  currencyMode: DashboardCurrencyMode;
  visibleCidCount: number;
  cachedAt: string;
  cacheKey: string;

  hero: {
    w6: HeroW6;
    w5: HeroW5;
  };
  sub: SubTiles;
  w8_monthlyPL: MonthlyPLRow[];
  w13_expense: ExpenseBlock;
  side: SideBlock;
  w10_gateway: GatewaySplitRow[];
  w15_alerts: AlertSummary;
  w11_topProjects: TopProjectsBlock;
  w17_strategyMatrix: StrategyMatrixBlock;
  dataHealth: DataHealth;
};
