import { prisma } from '../db';
import { dispatchAlertTelegram } from '../telegram';
import { notifyAlertCreated } from '../notifications';
import { emitEvent } from '../event-bus';
import { serialize } from '../prisma-serialized';
import * as rules from './rules';

export type EvalContext = {
  cid: string;
  newCampaignIds: Set<number>;
};

export async function evaluateAccount(accountId: number, ctx: EvalContext) {
  const account = await prisma.googleAdsAccount.findUnique({
    where: { id: accountId },
    include: { campaigns: true },
  });
  if (!account) return [];

  const candidates: rules.AlertCandidate[] = [];

  const accLike = {
    cid: account.cid,
    status: account.status,
    paymentStatus: account.paymentStatus,
    billingDate: account.billingDate,
    billingRemainingDays: account.billingRemainingDays,
    lastSyncAt: account.lastSyncAt,
  };
  push(candidates, rules.ruleBillingDueSoon(accLike));
  push(candidates, rules.rulePaymentIssue(accLike));
  push(candidates, rules.ruleAccountStatus(accLike));

  const today = new Date().toISOString().slice(0, 10);
  for (const rawC of account.campaigns) {
    const c = serialize(rawC);
    push(candidates, rules.ruleCampaignNoSpend(c, account.cid));
    if (ctx.newCampaignIds.has(c.id)) candidates.push(rules.ruleNewCampaign(c, account.cid));

    const last3 = serialize(await prisma.campaignDailyMetric.findMany({
      where: { campaignId: c.id, date: { not: today } },
      orderBy: { date: 'desc' }, take: 3,
    }));
    if (last3.length >= 1) {
      const avgCost = avg(last3.map((m) => m.cost));
      const avgCtr = avg(last3.map((m) => m.ctr));
      const avgCpc = avg(last3.map((m) => m.avgCpc));
      push(candidates, rules.ruleCampaignSpendSpike(c, avgCost, account.cid));
      push(candidates, rules.ruleCtrDrop(c, avgCtr, account.cid));
      push(candidates, rules.ruleCpcSpike(c, avgCpc, account.cid));
    }
  }

  await Promise.allSettled(
    candidates.map((cand) => upsertAndDispatch(cand, account.projectId)),
  );
  return candidates;
}

export async function evaluateAllAccountsForStaleness() {
  const accounts = await prisma.googleAdsAccount.findMany({
    select: { id: true, cid: true, lastSyncAt: true, projectId: true },
  });
  const created: rules.AlertCandidate[] = [];
  for (const a of accounts) {
    const cand = rules.ruleAccountNotSynced({ cid: a.cid, lastSyncAt: a.lastSyncAt });
    if (cand) {
      created.push(cand);
      await upsertAndDispatch(cand, a.projectId);
    }
  }
  return created;
}

async function upsertAndDispatch(candidate: rules.AlertCandidate, projectId: number | null) {
  const existing = await prisma.alert.findFirst({
    where: {
      type: candidate.type,
      relatedCid: candidate.relatedCid,
      relatedCampaignId: candidate.relatedCampaignId ?? null,
      status: 'OPEN',
    },
  });
  if (existing) {
    await prisma.alert.update({
      where: { id: existing.id },
      data: {
        lastSeenAt: new Date(),
        severity: candidate.severity,
        message: candidate.message ?? existing.message,
      },
    });
    return existing;
  }
  const created = await prisma.alert.create({
    data: {
      type: candidate.type,
      severity: candidate.severity,
      title: candidate.title,
      message: candidate.message,
      relatedCid: candidate.relatedCid,
      relatedCampaignId: candidate.relatedCampaignId,
      status: 'OPEN',
    },
  });
  emitEvent({ type: 'alert-created', cid: created.relatedCid, severity: created.severity, alertId: created.id, type_: created.type });
  // Dispatch song song: Telegram + in-app notification + email (nếu severity cao + user opted-in)
  await Promise.allSettled([
    dispatchAlertTelegram(created, projectId),
    notifyAlertCreated(created).catch(() => undefined),
  ]);
  return created;
}

function push<T>(arr: T[], v: T | null | undefined) { if (v) arr.push(v); }
function avg(arr: Array<number | null | undefined>): number {
  const xs = arr.map((v) => Number(v)).filter((v) => Number.isFinite(v));
  if (xs.length === 0) return 0;
  return xs.reduce((s, v) => s + v, 0) / xs.length;
}
