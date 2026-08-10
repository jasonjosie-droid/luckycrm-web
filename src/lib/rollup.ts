import { prisma } from './db';
import { num, type Numeric } from './format';
import { paybackRatio } from './affiliate-kpi';
import { commissionRowUsdReceived } from './analytics/commission-usd';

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
  // R5 (2026-08-10) — số row bị TÍNH costUsd = 0 do convRateUsd NULL nhưng cost > 0.
  // Không im lặng cắt: nếu > 0 thì có CID chi tiêu thật đang bị bỏ khỏi tổng USD.
  // Xem [[project-rollup-pipeline-broken]] mắt 5. Ca C3(a) đã lập luật "đừng cắt
  // âm thầm" nhưng chỉ áp 1 chỗ — đây là chỗ thứ hai cùng luật.
  zeroRateSkips: number;
};

// R5 helper · quy đổi cost sang USD, nhận biết trường hợp convRateUsd NULL/0.
// Trả 0 usd + increment skip khi rate không có mà cost > 0.
// TẦNG DƯỚI 1 chỗ (2 vòng bucket dailyBuckets + offerBuckets cùng gọi) — chống
// mirror console.warn ra nhiều bản (luật [[second-copy-always-drifts]]).
function convertCostToUsd(cost: number, convRateUsd: unknown, result: RollupResult, ctx: string): number {
  const rate = num(convRateUsd as Numeric);
  if (rate > 0) return cost * rate;
  if (cost > 0) {
    result.zeroRateSkips++;
    console.warn(
      `[rollup] convRateUsd NULL nhưng cost=${cost} > 0 (${ctx}) — costUsd cộng 0. ` +
      `Nếu skips lớn, chạy backfill convRateUsd hoặc kiểm sync-upsert.`,
    );
  }
  return 0;
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400 * 1000).toISOString().slice(0, 10);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// L-4 · Enumerate dates in [from, to] inclusive as "YYYY-MM-DD" strings.
// Used by rollup to intersect with closed-period set.
function enumerateDates(from: string, to: string): string[] {
  const out: string[] = [];
  const start = new Date(from + 'T00:00:00Z');
  const end = new Date(to + 'T00:00:00Z');
  for (let t = start.getTime(); t <= end.getTime(); t += 86400 * 1000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

// L-4 F-6 guard (2026-08-05, N3) · dates whose (year, month) already has a
// closed AccountStatementPeriod are frozen. Rollup must not delete/re-insert
// rows for those dates or the closed-book invariant breaks.
//
// ⚠️ SCOPE: khoá theo THÁNG, không theo CID. Nếu MỘT CID chốt sổ T7 thì rollup
// T7 của TOÀN BỘ workspace + mọi offer đều bị khoá theo. Điều này rộng hơn ý
// "kỳ đã đóng" theo từng CID, nhưng an toàn về hướng: rollup chỉ có thể GIỮ
// dữ liệu, không bao giờ ghi đè cái đã khoá. Jason chấp nhận trade-off vì
// close-book flow hiện chỉ dùng ở cấp workspace (không có case chốt sổ 1 CID
// mà bỏ dở CID khác trong cùng workspace). Nếu tương lai thay đổi, đổi guard
// sang per-CID: cần join DailyRollup(accountId?) vào AccountStatementPeriod
// theo (workspaceId, cid, year, month).
//
// Returns Set<"YYYY-MM"> of closed periods across ALL workspaces (see scope note).
async function loadClosedYearMonths(): Promise<Set<string>> {
  const closed = await prisma.accountStatementPeriod.findMany({
    where: { closedAt: { not: null } },
    select: { year: true, month: true },
  });
  const set = new Set<string>();
  for (const p of closed) {
    set.add(`${p.year}-${String(p.month).padStart(2, '0')}`);
  }
  return set;
}

function isClosedDate(dateStr: string, closedYm: Set<string>): boolean {
  if (closedYm.size === 0) return false;
  // dateStr = "YYYY-MM-DD"
  return closedYm.has(dateStr.slice(0, 7));
}

// Recompute DailyRollup for date range [dateFrom, dateTo].
export async function rollupDaily(dateFrom: string, dateTo: string): Promise<RollupResult> {
  const result: RollupResult = { daysProcessed: 0, dailyRollupRows: 0, offerRollupRows: 0, errors: [], zeroRateSkips: 0 };

  const closedYm = await loadClosedYearMonths();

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
        // R1 (2026-08-10) — status cần cho commissionRowUsdReceived (Jason chốt
        // 2026-08-06 phương án B: DailyRollup*.commissionUsd = RECEIVED-only,
        // khớp Cash system §5 vì W11 chia commissionUsd cho paymentsTotalUsd).
        status: true,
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
    b.costUsd += convertCostToUsd(cost, acc.convRateUsd, result, `daily ws=${workspaceId} date=${m.date} cur=${currency}`);
    if (m.campaign.status !== 'PAUSED' && m.campaign.status !== 'REMOVED') {
      b.activeCampaigns.add(m.campaign.id);
    }
  }

  // R1 (2026-08-10) · Aggregate commission → USD theo (workspaceId, date).
  // Chỉ RECEIVED (Jason chốt phương án B, §4 BILLING_CANON). commissionRowUsdReceived
  // trả 0 cho non-USD (gap: CommissionEntry không có cột tỷ giá per-row).
  // Insert bucket riêng "no attribution" (gpmProfileId=null, employeeId=null,
  // currency='USD') sau vòng insert dailyBuckets — không merge vào ads bucket
  // vì commission không attribute được employee/profile, gộp vào 1 employee cụ
  // thể sẽ đếm sai leaderboard.
  const commissionUsdByWsDate = new Map<string, { workspaceId: number; date: string; commissionUsd: number }>();
  for (const c of commissions) {
    const usd = commissionRowUsdReceived(c);
    if (usd === 0) continue;
    const workspaceId = c.workspaceId ?? 0;
    const key = `${workspaceId}|${c.entryDate}`;
    let b = commissionUsdByWsDate.get(key);
    if (!b) {
      b = { workspaceId, date: c.entryDate, commissionUsd: 0 };
      commissionUsdByWsDate.set(key, b);
    }
    b.commissionUsd += usd;
  }

  // L-4 F-6 (2026-08-05, N3) · deleteMany was ranged wholesale. Closed periods
  // are frozen — narrow the delete to OPEN dates only so cron re-runs after
  // close-book don't clobber locked numbers. Dates whose YYYY-MM sits in
  // AccountStatementPeriod.closedAt keep their existing rollup row untouched;
  // create loop below also skips them.
  const rangeDates = enumerateDates(dateFrom, dateTo);
  const openDates = rangeDates.filter((d) => !isClosedDate(d, closedYm));
  const skippedClosedDates = rangeDates.filter((d) => isClosedDate(d, closedYm));
  if (openDates.length > 0) {
    await prisma.dailyRollup.deleteMany({ where: { date: { in: openDates } } });
    await prisma.dailyRollupByOffer.deleteMany({ where: { date: { in: openDates } } });
  }
  if (skippedClosedDates.length > 0) {
    result.errors.push(
      `skipped-closed-dates:${skippedClosedDates.length} (first: ${skippedClosedDates[0]}, last: ${skippedClosedDates[skippedClosedDates.length - 1]})`,
    );
  }

  // Insert DailyRollup — skip buckets whose date is in a closed period.
  for (const b of dailyBuckets.values()) {
    if (isClosedDate(b.date, closedYm)) continue;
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
          // commissionAmount + commissionUsd chỉ có trong "commission bucket"
          // riêng bên dưới (không attribute theo employee/profile). Ads bucket
          // hard-code 0 để không đếm nhầm ở bucket có employeeId.
          commissionAmount: 0,
          commissionUsd: 0,
        },
      });
      result.dailyRollupRows++;
    } catch (err) {
      result.errors.push(`daily ${b.date} ${b.workspaceId}: ${(err as Error).message}`);
    }
  }

  // R1 (2026-08-10) · Insert commission-only DailyRollup bucket (no attribution).
  // Một hàng per (workspaceId, date) với gpmProfileId=null, employeeId=null,
  // currency='USD'. commissionUsd = RECEIVED-only theo helper commissionRowUsdReceived.
  // Trước R1: hard-code 0 (mắt 4 đường ống rollup — xem [[project-rollup-pipeline-broken]]).
  for (const b of commissionUsdByWsDate.values()) {
    if (isClosedDate(b.date, closedYm)) continue;
    try {
      await prisma.dailyRollup.create({
        data: {
          workspaceId: b.workspaceId,
          date: b.date,
          gpmProfileId: null,
          employeeId: null,
          currency: 'USD',
          clicks: 0,
          impressions: 0,
          cost: 0,
          costUsd: 0,
          activeCampaigns: 0,
          activeAlerts: 0,
          commissionAmount: 0, // native aggregate không xác định do multi-currency; giữ 0 để không lừa.
          commissionUsd: b.commissionUsd,
        },
      });
      result.dailyRollupRows++;
    } catch (err) {
      result.errors.push(`daily-comm ${b.date} ${b.workspaceId}: ${(err as Error).message}`);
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
    b.costUsd += convertCostToUsd(cost, acc.convRateUsd, result, `offer ws=${workspaceId} date=${m.date} oid=${oid}`);
  }

  for (const c of commissions) {
    const workspaceId = c.workspaceId ?? 0;
    const key = `${workspaceId}|${c.entryDate}|${c.affiliateOfferId}|${c.currency}`;
    let b = offerBuckets.get(key);
    if (!b) {
      b = { workspaceId, date: c.entryDate, affiliateOfferId: c.affiliateOfferId, currency: c.currency, clicks: 0, cost: 0, costUsd: 0, commissionAmount: 0, commissionUsd: 0 };
      offerBuckets.set(key, b);
    }
    // commissionAmount native — mọi status (behavior gốc, không đổi để không phá
    // consumer strategy-matrix đọc `roi = paybackRatio(commissionAmount, cost)`).
    b.commissionAmount += num(c.grossAmount);
    // R1 (2026-08-10) · commissionUsd RECEIVED-only theo Jason chốt phương án B
    // (2026-08-06 §4 BILLING_CANON). Khớp Cash system §5 vì W11 chia commissionUsd
    // cho paymentsTotalUsd (cash). Trước R1: hard-code 0 — mắt 4 đứt.
    b.commissionUsd += commissionRowUsdReceived(c);
  }

  for (const b of offerBuckets.values()) {
    if (isClosedDate(b.date, closedYm)) continue;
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
  return withRollupLock(() => rollupDaily(daysAgo(days), today()));
}

// R2 (2026-08-10) · Rollup with explicit date range — same lock, same
// idempotence, chỉ khác cửa sổ. Dùng cho backfill khoảng ngày cụ thể (ví dụ
// mắt 3 mất 29/07→02/08 vì cron mặc định chỉ phủ 7 ngày gần nhất).
// Caller phải validate `dateFrom` `dateTo` format YYYY-MM-DD và from ≤ to.
export async function rollupRange(dateFrom: string, dateTo: string): Promise<RollupResult | { skipped: true; reason: string }> {
  return withRollupLock(() => rollupDaily(dateFrom, dateTo));
}

// Internal — acquire lock, run fn, release. Trả sentinel skipped nếu lock bận.
async function withRollupLock<T>(fn: () => Promise<T>): Promise<T | { skipped: true; reason: string }> {
  const locked = await tryAcquireRollupLock();
  if (!locked) {
    return { skipped: true, reason: 'another rollup instance holds the advisory lock' };
  }
  try {
    return await fn();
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
