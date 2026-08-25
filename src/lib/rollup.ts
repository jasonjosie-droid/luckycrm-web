import { prisma } from './db';
import { num, type Numeric } from './format';
import { paybackRatio } from './affiliate-kpi';
import {
  commissionRowUsdReceivedWithCtx,
  commissionRowUsdPendingWithCtx,
} from './analytics/commission-usd';
import { getCommissionUsdContextByWorkspace, emptyUsdCtx } from './analytics/commission-usd-context';
import { latestMetricPerCampaign } from './analytics/campaign-metric-latest';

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

  // K3b V5 · saleRateMap PER workspace — tránh leak rate chéo tenant (RULE-2).
  // rollup chạy toàn cục; consumer khác (single-ws) dùng `getCommissionUsdContext(wsWhere)`.
  const usdCtxByWs = await getCommissionUsdContextByWorkspace();
  const anyUsdId = usdCtxByWs.values().next().value?.usdCurrencyId ?? null;
  const noSaleCtx = emptyUsdCtx(anyUsdId);

  const [metricsRaw, commissions] = await Promise.all([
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
                // F5 (2026-08-11) · FALLBACK cho mắt 2 — CampaignOfferMap = 0 vì
                // `matchAllCampaigns` cần `Campaign.primaryDomain` mà Google
                // CampaignService.List trả `finalUrls = "[]"` (thiết kế Google —
                // xem [[project-cockpit-a2-v3-shipped]]). A2-2 đã backfill
                // GoogleAdsAccount.affiliateOfferId từ topAds ⇒ dùng làm nguồn
                // ref-code cho rollup. INV-1 (1 CID = 1 ref) đảm bảo mọi campaign
                // của CID đó thuộc đúng ref đó — KHÔNG pro-rata, KHÔNG suy diễn.
                affiliateOfferId: true,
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
        // R vòng SỬA (2026-08-11) — status cần cho CẢ HAI helper:
        //   commissionRowUsdReceived → commissionUsd (cash · RECEIVED-only)
        //   commissionRowUsdPending  → commissionUsdAccrual (accrual · RECEIVED+APPROVED+PENDING)
        // Vòng đầu (405bf9f) chỉ gọi Received; §HF-2 (25/08) đóng γ ở W11:
        // Ads/roi/pnl của TopProjects nay dùng `netCostPeriodUsd` (nguồn
        // AccountStatementPeriod · D232/D235), CÙNG trục kỳ với cột accrual
        // — không còn chéo hệ. Cột commission ở đây vẫn phân đôi RECEIVED
        // vs ACCRUAL để giữ N4 hai cột lãi.
        status: true,
        affiliateOfferId: true,
        workspaceId: true,
        // K3b V5 · 3 field mới cho ctx-path — non-USD sang được USD qua saleRateMap.
        currencyId: true,
        saleRateVnd: true,
        soldAt: true,
      },
    }),
  ]);

  // 🟥 KHỐI S (2026-08-11) — GIẢM tập metrics về latest-per-campaign TRƯỚC KHI
  // fold vào bucket. `CampaignDailyMetric` là SNAPSHOT LUỸ KẾ ghi LẶP dưới nhiều
  // `date` khác nhau (xem [[campaign-daily-metric-is-snapshot]]) ⇒ nếu iterate
  // toàn bộ `metricsRaw`, cả 2 bucket sẽ CỘNG cùng một tổng luỹ kế N lần (N =
  // số lần sync trong khoảng, khác theo CID). Prod 11/08 đo được rollup = 5.6×
  // snapshot toàn thời — chính là hiệu ứng này. Helper trả 1 dòng/campaign =
  // dòng có `date` mới nhất — SUM ra tổng luỹ kế thật của tập campaign trong
  // khoảng. `clicks`/`impressions` cùng bệnh (schema field snapshot lặp), nên
  // dùng chung `metrics` filtered cho CẢ 2 vòng bucket bên dưới.
  const metrics = latestMetricPerCampaign(metricsRaw, (m) => m.campaign.id);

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

  // F4 (2026-08-11 · vòng SỬA khối R) — GỠ "commission bucket cho DailyRollup".
  // Vòng đầu R (405bf9f) thêm map `commissionUsdByWsDate` + insert bucket riêng
  // (gpmProfileId=null, employeeId=null, currency='USD') vào DailyRollup. Đo lại
  // consumer: W8 `queryMonthlyPL` select `commissionUsd` nhưng KHÔNG dùng
  // (vòng gộp chỉ đọc `costUsd`); comm của W8 lấy từ CommissionEntry trực tiếp
  // (fetch-data.ts:583-589). ⇒ bucket đó không consumer nào đọc = hàng DB rác.
  // Rủi ro kèm theo: `@@unique([workspaceId,date,gpmProfileId,employeeId,currency])`
  // với NULL≠NULL ⇒ trùng key logic với ads bucket khi account không có profile/
  // employee và currency USD. Gỡ nay để dọn nợ trước khi khối D dựng UI trên
  // tầng dữ liệu này. Bucket per-offer commission (DailyRollupByOffer) VẪN GIỮ —
  // đó là nơi W11 đọc thật.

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
  // 🟥 DailyRollup KHÔNG chứa commission (F4 vòng SỬA R gỡ commission bucket).
  // `commissionAmount`/`commissionUsd` = 0 CỐ Ý: cột còn trong schema để tương
  // thích nhưng KHÔNG có consumer nào đọc chúng từ đây. Commission ở tầng offer
  // (DailyRollupByOffer.commissionUsd + .commissionUsdAccrual) và W8 đọc trực
  // tiếp CommissionEntry (fetch-data.ts:583-589).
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
    commissionUsdAccrual: number;
  }>();

  for (const m of metrics) {
    // F5 (2026-08-11) · Ưu tiên KHÔNG được đảo:
    //   1. `offerMap.affiliateOfferId` — manual override (ghi bởi manualMatchCampaign)
    //   2. `account.affiliateOfferId`   — fallback từ topAds (A2-2 backfill)
    // Đảo thứ tự = vô hiệu hoá manual override. `??` chỉ nhảy fallback khi
    // priority 1 là null/undefined (giữ đúng bán chất "override thắng").
    const oid = m.campaign.offerMap?.affiliateOfferId ?? m.campaign.account.affiliateOfferId;
    if (oid == null) continue;
    const acc = m.campaign.account;
    const workspaceId = acc.workspaceId ?? 0;
    const currency = m.currency || acc.currency || 'USD';
    const key = `${workspaceId}|${m.date}|${oid}|${currency}`;
    let b = offerBuckets.get(key);
    if (!b) {
      b = { workspaceId, date: m.date, affiliateOfferId: oid, currency, clicks: 0, cost: 0, costUsd: 0, commissionAmount: 0, commissionUsd: 0, commissionUsdAccrual: 0 };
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
      b = { workspaceId, date: c.entryDate, affiliateOfferId: c.affiliateOfferId, currency: c.currency, clicks: 0, cost: 0, costUsd: 0, commissionAmount: 0, commissionUsd: 0, commissionUsdAccrual: 0 };
      offerBuckets.set(key, b);
    }
    // commissionAmount native — mọi status (behavior gốc, không đổi để không phá
    // consumer strategy-matrix đọc `roi = paybackRatio(commissionAmount, cost)`).
    b.commissionAmount += num(c.grossAmount);
    // R vòng SỬA (2026-08-11) · HAI CỘT commission — Jason chốt Option C.
    //   commissionUsd        = RECEIVED-only           → hệ TIỀN MẶT (BILLING_CANON §5)
    //   commissionUsdAccrual = RECEIVED+APPROVED+PENDING → hệ DỒN TÍCH (§5)
    // DECLINED không đếm ở cả 2 (helper commissionRowUsdPending loại DECLINED
    // qua isPendingLikeStatus). §HF-2 (25/08) đóng γ ở W11: mẫu số nay là
    // `netCostPeriodUsd` (nguồn AccountStatementPeriod · D232/D235), CÙNG trục
    // kỳ với cột accrual của commission — chéo hệ γ per-ngày cũ đã hết.
    // K3b V5 · ctx PER workspace của row (khoá 0 = workspaceId IS NULL).
    // Không có ctx (workspace chưa có bán USD nào) ⇒ noSaleCtx: USD native vẫn quy được,
    // non-USD không quy được ⇒ 0 (thà thiếu số còn hơn bịa cross-rate · Q2).
    const wsCtx = usdCtxByWs.get(c.workspaceId ?? 0) ?? noSaleCtx;
    b.commissionUsd        += commissionRowUsdReceivedWithCtx(c, wsCtx);
    b.commissionUsdAccrual += commissionRowUsdPendingWithCtx(c, wsCtx);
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
          commissionUsdAccrual: b.commissionUsdAccrual,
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
