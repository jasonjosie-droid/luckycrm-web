// Analytics Hub · Phase A · deep-link URL params schema (whitelist).
// D30 · deep-link scope + FIX-P6 · reject unknown params + coerce
// invalid values to safe defaults (never throw on user input).
//
// Contract source: PLAN §7.2 + DATA_CONTRACT §3. When adding a new
// param, update BOTH files + regenerate the matching Node test in
// tests/analytics-deep-link.test.mjs.
//
// Kept PURE (no React/Prisma/fs imports) so both RSC and client can
// consume it. Server pages call parseDeepLink() before hitting Prisma;
// invalid values fall back to the "Default" column of the plan tables.

import {
  parseTimeframeParam,
  type TimeframeInput,
} from '@/lib/dashboard/timeframe';

export type TabSlug =
  | 'commission'
  | 'net-profit'
  | 'total-pay'
  | 'total-ads'
  | 'budget-ring'
  | 'expense'
  | 'top-projects'
  | 'strategy-matrix'
  | 'cid-risk'
  | 'employees-tasks'
  | 'employees-activity';

// --- Per-tab whitelists (values from PLAN §7.2 / DATA_CONTRACT §3) --------

const GATEWAYS = ['PAYPAL', 'WISE', 'PAYONEER', 'CRYPTO', 'UNKNOWN'] as const;
// M2-b (2026-08-07 · FIX-M2): thêm PAYMENT_ISSUE — đồng bộ với dangerStatus
// (fetch-data.ts) + RISK_STATUSES + STATUSES (cid-risk/page.tsx). Trước fix:
// `?status=PAYMENT_ISSUE` bị parseDeepLink coerce về 'risk' → nút filter không
// làm gì được, hàng đợi quản lý mất CID có alert CRITICAL.
// IA/N1b-1 (2026-08-12): thêm 'unresolved' — bucket §4.5e, băng đỏ strip
// /affiliate-offers trỏ vào (`?status=unresolved`) · KT/K2b đổi tên route. Bảng chuyển sang đọc
// fetchUnresolvedCidsDetail thay riskBucket khi active.
const CID_RISK_STATUS = ['ACTIVE', 'LIMITED', 'SUSPENDED', 'PAYMENT_ISSUE', 'CANCELLED', 'PAUSED', 'LOW_BAL', 'DEACTIVE', 'risk', 'unresolved'] as const;
const PRIORITY = ['HIGH', 'MED', 'LOW'] as const;
const TP_MODE = ['agg', 'detail'] as const;
const ORDER = ['asc', 'desc'] as const;
const PAGE_SIZE = [25, 50, 100] as const;

export type Order = typeof ORDER[number];
export type PageSize = typeof PAGE_SIZE[number];

// --- Sort column whitelist per tab (see whitelist-sort.ts) ----------------

export const SORT_COLS: Record<TabSlug, readonly string[]> = {
  'commission':         ['entryDate', 'grossAmount', 'gateway', 'refCode', 'domain'],
  'net-profit':         ['month'],
  'total-pay':          ['paymentsTotalUsd', 'lastPaymentDate', 'balanceAmount', 'cid'],
  'total-ads':          ['spendTotalUsd', 'avgCpc', 'impressions', 'ctr', 'cid'],
  'budget-ring':        ['budgetEffPct', 'cid'],
  'expense':            ['amountUsd', 'spendDate', 'category', 'employee'],
  'top-projects':       ['pnlUsd', 'totalPayUsd', 'adsSpendAccrualUsd', 'commissionUsd', 'commissionAccrualUsd', 'roi1'],
  'strategy-matrix':    [],
  'cid-risk':           ['balanceUsd', 'balanceNative', 'lastPaymentDate', 'closedAt', 'cid'],
  'employees-tasks':    ['dueAt', 'priority', 'title'],
  'employees-activity': ['at'],
};

// --- Default sort per tab (§7.1 PLAN) -------------------------------------

export const DEFAULT_SORT: Record<TabSlug, { col: string; order: Order }> = {
  'commission':         { col: 'entryDate',        order: 'desc' },
  'net-profit':         { col: 'month',            order: 'desc' },
  'total-pay':          { col: 'paymentsTotalUsd', order: 'desc' },
  'total-ads':          { col: 'spendTotalUsd',    order: 'desc' },
  'budget-ring':        { col: 'budgetEffPct',     order: 'asc' },
  'expense':            { col: 'amountUsd',        order: 'desc' },
  'top-projects':       { col: 'pnlUsd',           order: 'desc' },
  'strategy-matrix':    { col: '',                 order: 'desc' },
  'cid-risk':           { col: 'balanceUsd',       order: 'asc' },
  'employees-tasks':    { col: 'dueAt',            order: 'asc' },
  'employees-activity': { col: 'at',               order: 'desc' },
};

// --- Parsed slice types per tab -------------------------------------------

// Timeframe v2 (2026-08-07) · tf mở rộng lên `TimeframeInput` để dung nạp
// custom range `{kind:'custom',from,to}`. Phase C đã đổi 12 consumer sang
// `const tf = parsed.tf` (không narrow).
// Phase D thêm `compare: boolean` — cờ user tick "So với kỳ trước" (URL ?cmp=1).
// Chỉ nhận '1' làm true; mọi giá trị khác (kể cả '0', 'true', 'abc') → false.
export type ParsedTimeframe = { tf: TimeframeInput; compare: boolean };
export type ParsedPagination = { page: number; pageSize: PageSize };
export type ParsedSort<S extends TabSlug> = { sort: string; order: Order; _tab: S };

export type CommissionParams = ParsedTimeframe & ParsedPagination & ParsedSort<'commission'> & {
  gateway?: typeof GATEWAYS[number];
  cid?: string;
  refCode?: string;
  domain?: string;
};

export type NetProfitParams = ParsedTimeframe & {
  domain?: string;
  refCode?: string;
};

export type TotalPayParams = ParsedTimeframe & ParsedPagination & ParsedSort<'total-pay'> & {
  cid?: string;
};

export type TotalAdsParams = ParsedTimeframe & ParsedPagination & ParsedSort<'total-ads'> & {
  cid?: string;
};

export type BudgetRingParams = ParsedTimeframe & ParsedSort<'budget-ring'> & {
  cid?: string;
};

export type ExpenseParams = ParsedTimeframe & ParsedPagination & ParsedSort<'expense'> & {
  category?: string;
  employee?: string;
};

export type TopProjectsParams = ParsedTimeframe & ParsedPagination & ParsedSort<'top-projects'> & {
  tp_mode: typeof TP_MODE[number];
  domain?: string;
};

export type StrategyMatrixParams = ParsedTimeframe & {
  strategy?: string;
  audience?: string;
};

export type CidRiskParams = ParsedPagination & ParsedSort<'cid-risk'> & {
  status?: typeof CID_RISK_STATUS[number];
  currency?: string;
};

export type TasksParams = ParsedPagination & ParsedSort<'employees-tasks'> & {
  priority?: typeof PRIORITY[number];
  assignee?: string;
  done?: boolean;
};

export type ActivityParams = ParsedPagination & ParsedSort<'employees-activity'> & {
  actor?: string;
  action?: string;
};

// --- Discriminated result type --------------------------------------------

export type ParseResult<S extends TabSlug> =
  S extends 'commission'         ? CommissionParams :
  S extends 'net-profit'         ? NetProfitParams :
  S extends 'total-pay'          ? TotalPayParams :
  S extends 'total-ads'          ? TotalAdsParams :
  S extends 'budget-ring'        ? BudgetRingParams :
  S extends 'expense'            ? ExpenseParams :
  S extends 'top-projects'       ? TopProjectsParams :
  S extends 'strategy-matrix'    ? StrategyMatrixParams :
  S extends 'cid-risk'           ? CidRiskParams :
  S extends 'employees-tasks'    ? TasksParams :
  S extends 'employees-activity' ? ActivityParams :
  never;

// --- Coercion primitives --------------------------------------------------

// Timeframe v2 (2026-08-07 · plans/20260807-timeframe-v2 §5.3) — hỗ trợ:
//   ?tf=<preset|alias|custom>   (?tf thắng ?from/?to khi mâu thuẫn — G6)
//   ?from=YYYY-MM-DD&?to=YYYY-MM-DD   (custom range, chuẩn hoá 5 bước D6)
//   ?tfy=YYYY   (chọn năm cho Q1..Q4)
// Fallback an toàn: URL trống hoặc invalid → '30D'.
function coerceTimeframe(sp: URLSearchParams): TimeframeInput {
  return parseTimeframeParam(sp).timeframe;
}

// Phase D · CHỈ chấp nhận '1'. '0'/'true'/'yes'/rác đều → false.
// Strict để URL bookmark có ?cmp=X không mong muốn không bật compare ngầm.
function coerceCompare(raw: string | null): boolean {
  return raw === '1';
}

function coerceOrder(raw: string | null): Order {
  return raw === 'asc' || raw === 'desc' ? raw : 'desc';
}

function coercePageSize(raw: string | null): PageSize {
  const n = raw == null ? NaN : Number(raw);
  return (PAGE_SIZE as readonly number[]).includes(n) ? (n as PageSize) : 50;
}

function coercePage(raw: string | null): number {
  const n = raw == null ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

function coerceSort<S extends TabSlug>(tab: S, raw: string | null): string {
  const list = SORT_COLS[tab];
  if (raw && (list as readonly string[]).includes(raw)) return raw;
  return DEFAULT_SORT[tab].col;
}

function inList<T extends string>(raw: string | null, list: readonly T[]): T | undefined {
  return raw && (list as readonly string[]).includes(raw) ? (raw as T) : undefined;
}

// --- Public parser --------------------------------------------------------

export function getTabSchema(tab: TabSlug): { sortCols: readonly string[]; defaultSort: { col: string; order: Order } } {
  return { sortCols: SORT_COLS[tab], defaultSort: DEFAULT_SORT[tab] };
}

export function parseDeepLink<S extends TabSlug>(tab: S, sp: URLSearchParams): ParseResult<S> {
  const tf = coerceTimeframe(sp);
  const compare = coerceCompare(sp.get('cmp'));
  const page = coercePage(sp.get('page'));
  const pageSize = coercePageSize(sp.get('pageSize'));
  const order = coerceOrder(sp.get('order'));
  const sort = coerceSort(tab, sp.get('sort'));

  switch (tab) {
    case 'commission': {
      const v: CommissionParams = {
        tf, compare, page, pageSize, sort, order, _tab: 'commission',
        gateway: inList(sp.get('gateway'), GATEWAYS),
        cid: sp.get('cid') ?? undefined,
        refCode: sp.get('refCode') ?? undefined,
        domain: sp.get('domain') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'net-profit': {
      const v: NetProfitParams = {
        tf, compare,
        domain: sp.get('domain') ?? undefined,
        refCode: sp.get('refCode') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'total-pay': {
      const v: TotalPayParams = {
        tf, compare, page, pageSize, sort, order, _tab: 'total-pay',
        cid: sp.get('cid') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'total-ads': {
      const v: TotalAdsParams = {
        tf, compare, page, pageSize, sort, order, _tab: 'total-ads',
        cid: sp.get('cid') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'budget-ring': {
      const bOrder: Order = sp.get('order') === 'desc' ? 'desc' : 'asc';
      const v: BudgetRingParams = {
        tf, compare, sort, order: bOrder, _tab: 'budget-ring',
        cid: sp.get('cid') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'expense': {
      const v: ExpenseParams = {
        tf, compare, page, pageSize, sort, order, _tab: 'expense',
        category: sp.get('category') ?? undefined,
        employee: sp.get('employee') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'top-projects': {
      const mode = inList(sp.get('tp_mode'), TP_MODE) ?? 'agg';
      const v: TopProjectsParams = {
        tf, compare, page, pageSize, sort, order, _tab: 'top-projects',
        tp_mode: mode,
        domain: sp.get('domain') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'strategy-matrix': {
      const v: StrategyMatrixParams = {
        tf, compare,
        strategy: sp.get('strategy') ?? undefined,
        audience: sp.get('audience') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'cid-risk': {
      const cOrder: Order = sp.get('order') === 'desc' ? 'desc' : 'asc';
      const v: CidRiskParams = {
        page, pageSize, sort, order: cOrder, _tab: 'cid-risk',
        status: inList(sp.get('status'), CID_RISK_STATUS),
        currency: sp.get('currency') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    case 'employees-tasks': {
      const tOrder: Order = sp.get('order') === 'desc' ? 'desc' : 'asc';
      const rawDone = sp.get('done');
      const done = rawDone === 'true' ? true : rawDone === 'false' ? false : undefined;
      const v: TasksParams = {
        page, pageSize, sort, order: tOrder, _tab: 'employees-tasks',
        priority: inList(sp.get('priority'), PRIORITY),
        assignee: sp.get('assignee') ?? undefined,
        done,
      };
      return v as ParseResult<S>;
    }
    case 'employees-activity': {
      const v: ActivityParams = {
        page, pageSize, sort, order, _tab: 'employees-activity',
        actor: sp.get('actor') ?? undefined,
        action: sp.get('action') ?? undefined,
      };
      return v as ParseResult<S>;
    }
    default: {
      // Exhaustive check — TS enforces every TabSlug is handled above.
      const _exhaustive: never = tab;
      throw new Error(`deep-link-schema: unknown tab '${String(_exhaustive)}'`);
    }
  }
}
