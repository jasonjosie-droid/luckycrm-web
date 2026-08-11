import { prisma } from './db';
import { emitEvent } from './event-bus';
import { log } from './logger';

const WINDOW_DAYS = 14;
const MIN_SAMPLES = 5;
const Z_SPIKE = 3.0;       // ≥ +3σ → URGENT
const Z_ACTION = 2.5;      // ≥ +2.5σ → ACTION
const Z_WATCH = 2.0;       // ≥ +2σ → WATCH
const MIN_IMPRESSIONS_FOR_CTR = 100;

export type Metric = 'cost' | 'clicks' | 'impressions' | 'ctr';
export type AnomalyKind = 'COST_SPIKE' | 'COST_DROP' | 'CLICKS_DROP' | 'CTR_DROP' | 'ZERO_ACTIVITY';

function severityFromZ(absZ: number): 'WATCH' | 'ACTION' | 'URGENT' {
  if (absZ >= Z_SPIKE) return 'URGENT';
  if (absZ >= Z_ACTION) return 'ACTION';
  return 'WATCH';
}

function mean(xs: number[]): number { return xs.length === 0 ? 0 : xs.reduce((s, x) => s + x, 0) / xs.length; }
function stddev(xs: number[], m: number): number {
  if (xs.length <= 1) return 0;
  const variance = xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(variance);
}

function zScore(value: number, m: number, sd: number): number {
  if (sd === 0) return value === m ? 0 : (value > m ? Infinity : -Infinity);
  return (value - m) / sd;
}

function isoDate(d: Date) { return d.toISOString().slice(0, 10); }

export type ScanResult = {
  accountsScanned: number;
  baselinesUpdated: number;
  anomaliesDetected: number;
  detections: Array<{ cid: string; kind: AnomalyKind; metric: Metric; observed: number; z: number; severity: string }>;
};

export async function runAnomalyScan(now: Date = new Date()): Promise<ScanResult> {
  const today = isoDate(now);
  const windowStart = new Date(now); windowStart.setDate(now.getDate() - WINDOW_DAYS);
  const windowStartStr = isoDate(windowStart);

  const accounts = await prisma.googleAdsAccount.findMany({ select: { id: true, cid: true, accountName: true } });
  const result: ScanResult = { accountsScanned: 0, baselinesUpdated: 0, anomaliesDetected: 0, detections: [] };

  for (const account of accounts) {
    result.accountsScanned++;
    // 🟡 NỢ (2026-08-11 khối S) — `CampaignDailyMetric.cost/clicks/impressions`
    // là SNAPSHOT LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]).
    // Hệ quả CỤ THỂ ở đây: `runAnomalyScan` dò bất thường trên `byDate[d]` —
    // nhưng `byDate[d]` toàn số giống nhau (mọi ngày = tổng luỹ kế) ⇒ z-score
    // ≈ 0 ⇒ **KHÔNG BAO GIỜ báo bất thường**. Đó là lý do khối anomaly hiện im
    // lặng dù prod có nhiều dao động thực. Chưa vá — cần nguồn spend theo ngày
    // (delta luỹ kế giữa 2 lần sync liên tiếp là hướng khả thi khi cần).
    const metrics = await prisma.campaignDailyMetric.findMany({
      where: {
        date: { gte: windowStartStr, lte: today },
        campaign: { accountId: account.id },
      },
      select: { date: true, cost: true, clicks: true, impressions: true },
    });
    if (metrics.length === 0) continue;

    const byDate = new Map<string, { cost: number; clicks: number; impressions: number }>();
    for (const m of metrics) {
      const prev = byDate.get(m.date) || { cost: 0, clicks: 0, impressions: 0 };
      byDate.set(m.date, {
        cost: prev.cost + Number(m.cost ?? 0),
        clicks: prev.clicks + (m.clicks || 0),
        impressions: prev.impressions + (m.impressions || 0),
      });
    }

    const baselineDays = [...byDate.keys()].filter((d) => d < today);
    if (baselineDays.length < MIN_SAMPLES) continue;

    const seriesCost = baselineDays.map((d) => byDate.get(d)!.cost);
    const seriesClicks = baselineDays.map((d) => byDate.get(d)!.clicks);
    const seriesImps = baselineDays.map((d) => byDate.get(d)!.impressions);
    const seriesCtr = baselineDays.map((d) => {
      const r = byDate.get(d)!;
      return r.impressions > 0 ? (r.clicks / r.impressions) * 100 : 0;
    });

    const stats = {
      cost: { m: mean(seriesCost), s: stddev(seriesCost, mean(seriesCost)) },
      clicks: { m: mean(seriesClicks), s: stddev(seriesClicks, mean(seriesClicks)) },
      impressions: { m: mean(seriesImps), s: stddev(seriesImps, mean(seriesImps)) },
      ctr: { m: mean(seriesCtr), s: stddev(seriesCtr, mean(seriesCtr)) },
    };

    for (const metric of ['cost', 'clicks', 'impressions', 'ctr'] as Metric[]) {
      const series = metric === 'cost' ? seriesCost : metric === 'clicks' ? seriesClicks : metric === 'impressions' ? seriesImps : seriesCtr;
      await prisma.anomalyBaseline.upsert({
        where: { accountId_metric: { accountId: account.id, metric } },
        create: {
          accountId: account.id, metric, windowDays: WINDOW_DAYS,
          mean: stats[metric].m, stddev: stats[metric].s, sampleCount: baselineDays.length,
          minValue: Math.min(...series), maxValue: Math.max(...series),
        },
        update: {
          mean: stats[metric].m, stddev: stats[metric].s, sampleCount: baselineDays.length,
          minValue: Math.min(...series), maxValue: Math.max(...series),
          computedAt: now,
        },
      });
      result.baselinesUpdated++;
    }

    const todayRow = byDate.get(today);
    if (!todayRow) continue;

    const todayCtr = todayRow.impressions > 0 ? (todayRow.clicks / todayRow.impressions) * 100 : 0;

    const anomalies: Array<{ metric: Metric; kind: AnomalyKind; observed: number; z: number }> = [];

    const zCost = zScore(todayRow.cost, stats.cost.m, stats.cost.s);
    if (Math.abs(zCost) >= Z_WATCH && Number.isFinite(zCost)) {
      anomalies.push({ metric: 'cost', kind: zCost > 0 ? 'COST_SPIKE' : 'COST_DROP', observed: todayRow.cost, z: zCost });
    }

    if (todayRow.impressions >= MIN_IMPRESSIONS_FOR_CTR) {
      const zCtr = zScore(todayCtr, stats.ctr.m, stats.ctr.s);
      if (zCtr <= -Z_WATCH && Number.isFinite(zCtr)) {
        anomalies.push({ metric: 'ctr', kind: 'CTR_DROP', observed: todayCtr, z: zCtr });
      }
    }

    if (stats.clicks.m > 5 && todayRow.clicks === 0 && todayRow.impressions === 0) {
      anomalies.push({ metric: 'clicks', kind: 'ZERO_ACTIVITY', observed: 0, z: -Infinity });
    } else {
      const zClicks = zScore(todayRow.clicks, stats.clicks.m, stats.clicks.s);
      if (zClicks <= -Z_SPIKE && stats.clicks.m > 5 && Number.isFinite(zClicks)) {
        anomalies.push({ metric: 'clicks', kind: 'CLICKS_DROP', observed: todayRow.clicks, z: zClicks });
      }
    }

    for (const anom of anomalies) {
      const absZ = Number.isFinite(anom.z) ? Math.abs(anom.z) : Z_SPIKE;
      const severity = severityFromZ(absZ);
      const title = `${anom.kind.replace(/_/g, ' ')} · ${account.accountName || account.cid}`;
      const message = `Metric ${anom.metric.toUpperCase()} · observed ${anom.observed.toFixed(2)} vs baseline mean ${stats[anom.metric].m.toFixed(2)} (σ=${stats[anom.metric].s.toFixed(2)}, z=${anom.z.toFixed(2)}). Window ${WINDOW_DAYS}d, n=${baselineDays.length}.`;

      const existingToday = await prisma.anomalyDetection.findFirst({
        where: { accountId: account.id, metric: anom.metric, kind: anom.kind, metricDate: today },
      });
      if (existingToday) continue;

      const alert = await prisma.alert.create({
        data: {
          type: 'ANOMALY_' + anom.kind,
          severity: severity === 'URGENT' ? 'HIGH' : severity === 'ACTION' ? 'MEDIUM' : 'LOW',
          title, message,
          status: 'OPEN', relatedCid: account.cid,
          meta: JSON.stringify({ metric: anom.metric, observed: anom.observed, baselineMean: stats[anom.metric].m, baselineStddev: stats[anom.metric].s, zScore: anom.z, windowDays: WINDOW_DAYS, sampleCount: baselineDays.length }),
        },
      });

      await prisma.anomalyDetection.create({
        data: {
          accountId: account.id, cid: account.cid, metric: anom.metric, kind: anom.kind,
          observedValue: anom.observed, baselineMean: stats[anom.metric].m, baselineStddev: stats[anom.metric].s,
          zScore: Number.isFinite(anom.z) ? anom.z : (anom.z > 0 ? 999 : -999),
          severity, alertId: alert.id, metricDate: today,
        },
      });

      emitEvent({ type: 'alert-created', cid: account.cid, severity: alert.severity, alertId: alert.id, type_: alert.type });
      result.anomaliesDetected++;
      result.detections.push({ cid: account.cid, kind: anom.kind, metric: anom.metric, observed: anom.observed, z: anom.z, severity });
    }
  }

  log.info(`anomaly scan: accounts=${result.accountsScanned} baselines=${result.baselinesUpdated} anomalies=${result.anomaliesDetected}`);
  return result;
}
