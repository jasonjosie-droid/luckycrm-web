import { prisma } from './db';
import { num } from './format';
import { paybackRatio } from './affiliate-kpi';

// Nightly rollup — pre-aggregate CampaignDailyMetric + CommissionEntry
// into DailyRollup + DailyRollupByOffer. Speeds up report queries 10-50x.
//
// Idempotent — re-computes last 7 days on every run (catches late-arriving syncs).

const ROLLUP_WINDOW_DAYS = 7;

// Dashboard v1 Phase A (2026-08-04) · advisory lock name.
// Prevents concurrent runs from same or different cron instances racing on
// DELETE-then-INSERT of the same date range. Lock scope = whole rollup pipeline.
const ROLLUP_LOCK_NAME = 'dash_rollup_cron';

export type RollupResult = {
  daysProcessed: number;
  dailyRollupRows: number;
  offerRollupRows: number;
  errors: string[];
};

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400 * 1000).toISOString().slice(0, 10);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// Recompute DailyRollup for date range [dateFrom, dateTo].
export async function rollupDaily(dateFrom: string, dateTo: string): Promise<RollupResult> {
  const result: RollupResult = { daysProcessed: 0, dailyRollupRows: 0, offerRollupRows: 0, errors: [] };

  const [metrics, commissions] = await Promise.all([
    prisma.campaignDailyMetric.findMany({
      where: { date: { gte: dateFrom, lte: dateTo } },
      select: {
        date: true,
        clicks: true,
        impressions: true,
        cost: true,
        currency: true,
        campaign: {
          select: {
            id: true,
            status: true,
            primaryDomain: true,
            account: {
              select: {
                workspaceId: true,
                primaryGpmProfileId: true,
                assignedEmployeeId: true,
                currency: true,
                convRateUsd: true,
              },
            },
            offerMap: { select: { affiliateOfferId: true } },
          },
        },
      },
    }),
    prisma.commissionEntry.findMany({
      where: { entryDate: { gte: dateFrom, lte: dateTo } },
      select: {
        entryDate: true,
        grossAmount: true,
        currency: true,
        affiliateOfferId: true,
        workspaceId: true,
      },
    }),
  ]);

  // Fold metrics into buckets keyed by (workspaceId, date, gpmProfileId?, employeeId?, currency)
  const dailyBuckets = new Map<string, {
    workspaceId: number;
    date: string;
    gpmProfileId: number | null;
    employeeId: number | null;
    currency: string;
    clicks: number;
    impressions: number;
    cost: number;
    costUsd: number;
    activeCampaigns: Set<number>;
  }>();

  for (const m of metrics) {
    const acc = m.campaign.account;
    const workspaceId = acc.workspaceId ?? 0;
    const currency = m.currency || acc.currency || 'USD';
    const gpmProfileId = acc.primaryGpmProfileId ?? null;
    const employeeId = acc.assignedEmployeeId ?? null;
    const key = `${workspaceId}|${m.date}|${gpmProfileId ?? 0}|${employeeId ?? 0}|${currency}`;
    let b = dailyBuckets.get(key);
    if (!b) {
      b = {
        workspaceId,
        date: m.date,
        gpmProfileId,
        employeeId,
        currency,
        clicks: 0,
        impressions: 0,
        cost: 0,
        costUsd: 0,
        activeCampaigns: new Set(),
      };
      dailyBuckets.set(key, b);
    }
    b.clicks += Math.round(num(m.clicks));
    b.impressions += Math.round(num(m.impressions));
    const cost = num(m.cost);
    b.cost += cost;
    b.costUsd += cost * (num(acc.convRateUsd) || 0);
    if (m.campaign.status !== 'PAUSED' && m.campaign.status !== 'REMOVED') {
      b.activeCampaigns.add(m.campaign.id);
    }
  }

  // Fold commissions into daily buckets — group by workspace + date + currency (no profile/employee attribution)
  const commissionsByDate = new Map<string, { workspaceId: number; date: string; currency: string; amount: number }>();
  for (const c of commissions) {
    const workspaceId = c.workspaceId ?? 0;
    const key = `${workspaceId}|${c.entryDate}|${c.currency}`;
    let b = commissionsByDate.get(key);
    if (!b) {
      b = { workspaceId, date: c.entryDate, currency: c.currency, amount: 0 };
      commissionsByDate.set(key, b);
    }
    b.amount += num(c.grossAmount);
  }

  // Delete existing rollup rows in range, then re-insert
  await prisma.dailyRollup.deleteMany({ where: { date: { gte: dateFrom, lte: dateTo } } });
  await prisma.dailyRollupByOffer.deleteMany({ where: { date: { gte: dateFrom, lte: dateTo } } });

  // Insert DailyRollup
  for (const b of dailyBuckets.values()) {
    try {
      await prisma.dailyRollup.create({
        data: {
          workspaceId: b.workspaceId,
          date: b.date,
          gpmProfileId: b.gpmProfileId,
          employeeId: b.employeeId,
          currency: b.currency,
          clicks: b.clicks,
          impressions: b.impressions,
          cost: b.cost,
          costUsd: b.costUsd,
          activeCampaigns: b.activeCampaigns.size,
          activeAlerts: 0,
          commissionAmount: 0,
          commissionUsd: 0,
        },
      });
      result.dailyRollupRows++;
    } catch (err) {
      result.errors.push(`daily ${b.date} ${b.workspaceId}: ${(err as Error).message}`);
    }
  }

  // Fold offer-level rollup
  const offerBuckets = new Map<string, {
    workspaceId: number;
    date: string;
    affiliateOfferId: number;
    currency: string;
    clicks: number;
    cost: number;
    costUsd: number;
    commissionAmount: number;
    commissionUsd: number;
  }>();

  for (const m of metrics) {
    const oid = m.campaign.offerMap?.affiliateOfferId;
    if (oid == null) continue;
    const acc = m.campaign.account;
    const workspaceId = acc.workspaceId ?? 0;
    const currency = m.currency || acc.currency || 'USD';
    const key = `${workspaceId}|${m.date}|${oid}|${currency}`;
    let b = offerBuckets.get(key);
    if (!b) {
      b = { workspaceId, date: m.date, affiliateOfferId: oid, currency, clicks: 0, cost: 0, costUsd: 0, commissionAmount: 0, commissionUsd: 0 };
      offerBuckets.set(key, b);
    }
    b.clicks += Math.round(num(m.clicks));
    const cost = num(m.cost);
    b.cost += cost;
    b.costUsd += cost * (num(acc.convRateUsd) || 0);
  }

  for (const c of commissions) {
    const workspaceId = c.workspaceId ?? 0;
    const key = `${workspaceId}|${c.entryDate}|${c.affiliateOfferId}|${c.currency}`;
    let b = offerBuckets.get(key);
    if (!b) {
      b = { workspaceId, date: c.entryDate, affiliateOfferId: c.affiliateOfferId, currency: c.currency, clicks: 0, cost: 0, costUsd: 0, commissionAmount: 0, commissionUsd: 0 };
      offerBuckets.set(key, b);
    }
    b.commissionAmount += num(c.grossAmount);
  }

  for (const b of offerBuckets.values()) {
    try {
      const roi = paybackRatio(b.commissionAmount, b.cost);
      await prisma.dailyRollupByOffer.create({
        data: {
          workspaceId: b.workspaceId,
          date: b.date,
          affiliateOfferId: b.affiliateOfferId,
          currency: b.currency,
          clicks: b.clicks,
          cost: b.cost,
          costUsd: b.costUsd,
          commissionAmount: b.commissionAmount,
          commissionUsd: b.commissionUsd,
          roi: roi != null && Number.isFinite(roi) ? roi : null,
        },
      });
      result.offerRollupRows++;
    } catch (err) {
      result.errors.push(`offer ${b.date} ${b.workspaceId}: ${(err as Error).message}`);
    }
  }

  const days = new Set<string>();
  for (const b of dailyBuckets.values()) days.add(b.date);
  for (const b of offerBuckets.values()) days.add(b.date);
  result.daysProcessed = days.size;
  return result;
}

// Wrapper — rollup last N days (idempotent). Serialized via pg_advisory_lock
// so overlapping cron ticks or manual triggers can't race on DELETE+INSERT.
// Returns a sentinel { skipped: true } when another instance holds the lock.
export async function rollupRecent(days = ROLLUP_WINDOW_DAYS): Promise<RollupResult | { skipped: true; reason: string }> {
  const locked = await tryAcquireRollupLock();
  if (!locked) {
    return { skipped: true, reason: 'another rollup instance holds the advisory lock' };
  }
  try {
    return await rollupDaily(daysAgo(days), today());
  } finally {
    await releaseRollupLock();
  }
}

// Postgres advisory lock helpers — session-scoped, non-blocking.
// hashtext() returns int4 which pg_try_advisory_lock accepts as bigint via promotion.
async function tryAcquireRollupLock(): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ locked: boolean }>>`
    SELECT pg_try_advisory_lock(hashtext(${ROLLUP_LOCK_NAME})) AS locked
  `;
  return rows[0]?.locked === true;
}

async function releaseRollupLock(): Promise<void> {
  await prisma.$queryRaw`SELECT pg_advisory_unlock(hashtext(${ROLLUP_LOCK_NAME}))`;
}
