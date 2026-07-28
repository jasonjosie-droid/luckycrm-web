import { prisma } from '../db';
import { generateInsightWithClaude, type AiCallMeta, type InsightResult } from './claude';
import { generateInsightWithGemini } from './gemini';
import type { AccountContext, InsightKind } from './prompts';
import { createHash } from 'crypto';

export type GenerateOptions = {
  kind: InsightKind;
  cid: string;
  createdById?: number | null;
};

export async function buildAccountContext(cid: string): Promise<AccountContext | null> {
  const account = await prisma.googleAdsAccount.findUnique({
    where: { cid },
    include: {
      campaigns: { take: 30, orderBy: { cost: 'desc' } },
      billingSnapshots: { take: 1, orderBy: { capturedAt: 'desc' } },
    },
  });
  if (!account) return null;

  const since = new Date();
  since.setDate(since.getDate() - 14);
  const sinceStr = since.toISOString().slice(0, 10);
  const metrics = await prisma.campaignDailyMetric.findMany({
    where: { date: { gte: sinceStr }, campaign: { accountId: account.id } },
    orderBy: { date: 'asc' },
  });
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

  let result: { insight: InsightResult; meta: AiCallMeta };
  try {
    result = await generateInsightWithClaude(opts.kind, ctx);
  } catch (claudeErr) {
    if (!process.env.GEMINI_API_KEY) throw claudeErr;
    try {
      result = await generateInsightWithGemini(opts.kind, ctx);
    } catch (geminiErr) {
      throw new Error(
        `both-providers-failed · claude: ${(claudeErr as Error).message} · gemini: ${(geminiErr as Error).message}`,
      );
    }
  }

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
