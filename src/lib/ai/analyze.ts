import { prisma } from '../db';
import { type AiCallMeta, type InsightResult } from './claude';
import { generateInsight, type AiProvider } from './providers';
import type { AccountContext, InsightKind } from './prompts';
import { serialize } from '../prisma-serialized';
import { createHash } from 'crypto';

export type GenerateOptions = {
  kind: InsightKind;
  cid: string;
  createdById?: number | null;
  provider?: AiProvider;
  // N1 (2026-07-30) — pass session để dùng AI Key Governance resolver.
  // Nếu bỏ, fallback env keys như trước (backward compat).
  session?: { userId: number; role: string };
  endpoint?: string;
};

export async function buildAccountContext(cid: string): Promise<AccountContext | null> {
  const accountRaw = await prisma.googleAdsAccount.findUnique({
    where: { cid },
    include: {
      campaigns: { take: 30, orderBy: { cost: 'desc' } },
      billingSnapshots: { take: 1, orderBy: { capturedAt: 'desc' } },
    },
  });
  if (!accountRaw) return null;
  const account = serialize(accountRaw);

  const since = new Date();
  since.setDate(since.getDate() - 14);
  const sinceStr = since.toISOString().slice(0, 10);
  // 🟡 NỢ (2026-08-11 khối S) — `CampaignDailyMetric.cost/clicks/impressions`
  // là SNAPSHOT LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]).
  // Hệ quả CỤ THỂ ở đây: chuỗi 14 ngày `byDate[d]` = tổng luỹ kế đến `d` (không
  // phải chi trong ngày `d`), nên AI reasoning nhìn thấy "spend flat 14 ngày"
  // hoặc "jump lớn khi campaign mới sync" — chẩn đoán sẽ lệch. Chưa vá vì cần
  // nguồn "spend theo ngày" thực. Khi ai/analyze chuyển sang đọc statement kỳ
  // (AccountStatementPeriod), xoá nợ ở đây cùng lúc.
  const metrics = serialize(await prisma.campaignDailyMetric.findMany({
    where: { date: { gte: sinceStr }, campaign: { accountId: account.id } },
    orderBy: { date: 'asc' },
  }));
  const byDate = new Map<string, { date: string; clicks: number; impressions: number; cost: number }>();
  for (const m of metrics) {
    const prev = byDate.get(m.date) || { date: m.date, clicks: 0, impressions: 0, cost: 0 };
    byDate.set(m.date, {
      date: m.date,
      clicks: prev.clicks + (m.clicks || 0),
      impressions: prev.impressions + (m.impressions || 0),
      cost: prev.cost + (m.cost || 0),
    });
  }

  const openAlerts = await prisma.alert.findMany({
    where: { relatedCid: cid, status: 'OPEN' },
    select: { type: true, severity: true, title: true },
    take: 8,
  });

  return {
    cid: account.cid,
    accountName: account.accountName,
    currency: account.currency,
    status: account.status,
    paymentStatus: account.paymentStatus,
    balanceAmount: account.balanceAmount,
    currentThresholdAmount: account.currentThresholdAmount,
    hiddenLimitAmount: account.hiddenLimitAmount,
    totalSpendAmount: account.totalSpendAmount,
    billingDate: account.billingDate,
    billingRemainingDays: account.billingRemainingDays,
    paymentMethodType: account.paymentMethodType,
    paymentMethodLast4: account.paymentMethodLast4,
    // v1.0.108+ Expert context
    businessName: account.businessName,
    country: account.country,
    timezone: account.timezone,
    isManager: account.isManager,
    alertsTotal: account.alertsTotal,
    spendTotal: account.spendTotal,
    paymentsTotal: account.paymentsTotal,
    feesTotal: account.feesTotal,
    campaigns: account.campaigns.map((c) => ({
      campaignName: c.campaignName,
      status: c.status,
      clicks: c.clicks,
      impressions: c.impressions,
      ctr: c.ctr,
      avgCpc: c.avgCpc,
      cost: c.cost,
      budgetAmount: c.budgetAmount,
    })),
    recentMetrics: [...byDate.values()],
    openAlerts,
  };
}

export async function generateAndStoreInsight(opts: GenerateOptions): Promise<{
  insight: InsightResult;
  meta: AiCallMeta;
  id: number;
}> {
  const ctx = await buildAccountContext(opts.cid);
  if (!ctx) throw new Error('cid-not-found');

  const promptHash = createHash('sha256')
    .update(opts.kind + '|' + ctx.cid + '|' + ctx.totalSpendAmount + '|' + ctx.recentMetrics.length)
    .digest('hex')
    .slice(0, 16);

  let result: { insight: InsightResult; meta: AiCallMeta } | undefined;
  const requestedProvider = (opts as { provider?: AiProvider }).provider;
  // N1: thread session + endpoint to enable key governance + audit trail.
  const commonOpts = { session: opts.session, endpoint: opts.endpoint };
  try {
    result = await generateInsight(opts.kind, ctx, { provider: requestedProvider, ...commonOpts });
  } catch (primaryErr) {
    // Fallback: try each other available provider
    const tried = new Set<AiProvider>();
    if (requestedProvider) tried.add(requestedProvider);
    const providers: AiProvider[] = ['claude', 'gemini', 'openai'];
    let lastErr = primaryErr as Error;
    let succeeded = false;
    for (const p of providers) {
      if (tried.has(p)) continue;
      try {
        result = await generateInsight(opts.kind, ctx, { provider: p, ...commonOpts });
        succeeded = true;
        break;
      } catch (err) {
        lastErr = err as Error;
        tried.add(p);
      }
    }
    if (!succeeded) throw new Error(`all-providers-failed: ${lastErr.message}`);
  }
  if (!result) throw new Error('all-providers-failed: no result');

  const stored = await prisma.aiInsight.create({
    data: {
      cid: opts.cid,
      kind: opts.kind,
      title: result.insight.title,
      summary: result.insight.summary,
      details: result.insight.details,
      recommendation: result.insight.recommendation,
      severity: result.insight.severity,
      provider: result.meta.provider,
      model: result.meta.model,
      tokensIn: result.meta.tokensIn,
      tokensOut: result.meta.tokensOut,
      promptHash,
      createdById: opts.createdById ?? null,
    },
  });

  return { ...result, id: stored.id };
}
