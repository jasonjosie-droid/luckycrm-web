import { PrismaClient } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { getWsScope } from './ws-context';

// P-A/P-B (2026-08-02): per-model builder for the active-workspace WHERE clause.
// Direct — model has a workspaceId column. Relation — scope via a parent that does
// (avoids denormalising workspaceId onto every child table).
// Auth/management models (Membership, Invite, LppToken, Workspace, User) are
// deliberately ABSENT — scoping them would break getEffectiveRole / workspace
// switching (they query across workspaces by design).
type ScopeBuilder = (wsId: number) => Record<string, unknown>;
const WORKSPACE_SCOPE: Record<string, ScopeBuilder> = {
  // Direct workspaceId column — ONLY models where workspaceId is NOT NULL and
  // fully backfilled. Scoping a nullable/unbackfilled column would hide rows with
  // NULL workspaceId. AiInsight still deferred (no workspaceId column yet).
  GoogleAdsAccount: (id) => ({ workspaceId: id }),
  Employee: (id) => ({ workspaceId: id }),
  Project: (id) => ({ workspaceId: id }),
  ApiKey: (id) => ({ workspaceId: id }),
  DailyRollup: (id) => ({ workspaceId: id }),
  DailyRollupByOffer: (id) => ({ workspaceId: id }),
  // P-B.3: treasury (tenant tag, decision 2026-08-02). Backfilled + write path now
  // derives workspaceId from active ws → safe to scope.
  FundContribution: (id) => ({ workspaceId: id }),
  Expense: (id) => ({ workspaceId: id }),
  CampaignTopup: (id) => ({ workspaceId: id }),
  PrepaidCard: (id) => ({ workspaceId: id }),
  // H9 fix (2026-08-03): AffiliateOffer + CommissionEntry were backfilled by
  // pb3b_commission_workspace_backfill but never added here. rollup.ts already
  // had a call site without manual scope (cron-only today, one bug away from
  // user-facing). Auto-scope so every future caller is safe by default.
  AffiliateOffer: (id) => ({ workspaceId: id }),
  CommissionEntry: (id) => ({ workspaceId: id }),
  // P-B.1: account-linked child models scoped via relation (account.workspaceId
  // is NOT NULL → safe, and no denormalised column needed).
  Campaign: (id) => ({ account: { workspaceId: id } }),
  BillingSnapshot: (id) => ({ account: { workspaceId: id } }),
  CampaignDailyMetric: (id) => ({ campaign: { account: { workspaceId: id } } }),
};

// Read operations whose `where` we can safely narrow. findUnique/findUniqueOrThrow
// are intentionally excluded (where accepts unique fields only → IDOR handled by
// explicit guards in P-C).
const SCOPED_READ_OPS = new Set<string>([
  'findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy',
]);

// Inject the active-workspace filter for Tier-A reads. Fail-SAFE default: when no
// scope is set (or bypass), return args unchanged (passthrough = pre-P-A behaviour).
function applyWorkspaceScope(model: string | undefined, operation: string, args: unknown): unknown {
  if (!model) return args;
  const builder = WORKSPACE_SCOPE[model];
  if (!builder) return args;
  if (!SCOPED_READ_OPS.has(operation)) return args;
  const scope = getWsScope();
  if (!scope || scope.bypass || scope.workspaceId == null) return args;
  const clause = builder(scope.workspaceId);
  const a = { ...((args as Record<string, unknown>) ?? {}) };
  const existing = a.where;
  a.where = existing ? { AND: [existing, clause] } : clause;
  return a;
}

// Decimal → number + BigInt → string.
// Reason: Next.js RSC serializer reject non-plain objects khi pass Server → Client Component.
// Prisma Decimal instance = object, BigInt = bigint (không có toJSON mặc định).
// Extension convert TẤT CẢ Prisma query results → plain values, 1 lần cho mọi endpoint.
function toPlain(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  if (v instanceof Decimal) return v.toNumber();
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof Date) return v;
  if (Array.isArray(v)) return v.map(toPlain);
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k in v as Record<string, unknown>) out[k] = toPlain((v as Record<string, unknown>)[k]);
    return out;
  }
  return v;
}

const g = globalThis as unknown as { prisma?: ReturnType<typeof makeClient> };

function makeClient() {
  return new PrismaClient({ log: ['error', 'warn'] }).$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const scopedArgs = applyWorkspaceScope(model, operation, args) as typeof args;
          const result = await query(scopedArgs);
          return toPlain(result);
        },
      },
    },
  });
}

export const prisma = g.prisma ?? makeClient();
if (process.env.NODE_ENV !== 'production') g.prisma = prisma;
