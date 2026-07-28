import { prisma } from './db';
import { normalizeCid, computeAccountStatus } from './cid';
import { evaluateAccount } from './alerts/engine';
import { emitEvent } from './event-bus';

export type EnvelopeItem = {
  cid?: string;
  source?: string;
  updatedAt?: string;
  sources?: string[];
  account?: Record<string, unknown> | null;
  overview?: Record<string, unknown> | null;
  campaigns?: Array<Record<string, unknown>> | null;
  fieldSource?: Record<string, string>;
};

export type Envelope = {
  deviceId?: string;
  extensionVersion?: string;
  syncedAt?: string;
  source?: string;
  gpmProfile?: { gpmProfileName?: string | null; gpmProfileId?: string | null } | null;
  items?: EnvelopeItem[];
};

function num(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
function str(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

export async function upsertEnvelope(body: Envelope, opts: { skipDevice?: boolean; deviceIdOverride?: string } = {}) {
  if (!body?.items || !Array.isArray(body.items)) throw new Error('no-items');

  const deviceId = opts.deviceIdOverride || body.deviceId || 'unknown';
  if (!opts.skipDevice) {
    await prisma.extensionDevice.upsert({
      where: { deviceId },
      update: {
        lastSeenAt: new Date(),
        extensionVersion: body.extensionVersion || undefined,
        gpmProfileName: body.gpmProfile?.gpmProfileName || undefined,
        gpmProfileId: body.gpmProfile?.gpmProfileId || undefined,
      },
      create: {
        deviceId,
        deviceToken: deviceId,
        extensionVersion: body.extensionVersion,
        gpmProfileName: body.gpmProfile?.gpmProfileName,
        gpmProfileId: body.gpmProfile?.gpmProfileId,
      },
    });
  }

  let upsertedAccounts = 0;
  let upsertedCampaigns = 0;
  const errors: string[] = [];

  for (const item of body.items) {
    const cid = normalizeCid(item.cid);
    if (!cid) { errors.push('skip:bad-cid'); continue; }
    try {
      const acc = (item.account || {}) as Record<string, unknown>;
      const billingRemainingDays = num(acc.billingRemainingDays);
      const accountData = {
        accountName: str(acc.accountName),
        currency: str(acc.currency),
        timezone: str(acc.timezone),
        status: str(acc.status),
        permissionLevel: str(acc.permissionLevel),
        accountType: str(acc.accountType),
        limitText: str(acc.limitText),
        hiddenLimitAmount: num(acc.hiddenLimitAmount),
        currentThresholdAmount: num(acc.currentThresholdAmount),
        balanceAmount: num(acc.balanceAmount),
        totalSpendAmount: num(acc.totalSpendAmount),
        accountCreatedDate: str(acc.accountCreatedDate),
        billingDate: str(acc.billingDate),
        billingRemainingDays,
        paymentMethodType: str(acc.paymentMethodType),
        paymentMethodLast4: str(acc.paymentMethodLast4),
        paymentStatus: str(acc.paymentStatus),
        // Extension v0.4+ fields:
        paymentThresholdAmount: num(acc.paymentThresholdAmount),
        nextPaymentDate: str(acc.nextPaymentDate),
        lastPaymentDate: str(acc.lastPaymentDate),
        lastPaymentAmount: num(acc.lastPaymentAmount),
        lastPaymentType: str(acc.lastPaymentType),
        paymentDeclinedAt: str(acc.paymentDeclinedAt),
        paymentWarning: str(acc.paymentWarning),
        currentMonthNetCost: num(acc.currentMonthNetCost),
        overdueBalanceAmount: num(acc.overdueBalanceAmount),
        adsRunningStatus: str(acc.adsRunningStatus),
        campaignsClicks: num(acc.campaignsClicks),
        campaignsImpressions: num(acc.campaignsImpressions),
        campaignsCtr: num(acc.campaignsCtr),
        campaignsAvgCpc: num(acc.campaignsAvgCpc),
        campaignsCost: num(acc.campaignsCost),
        // Domain list từ /aw/ads scan (JSON serialize array)
        advertisingDomains: Array.isArray(item.domains) && item.domains.length > 0
          ? JSON.stringify(item.domains.slice(0, 20))
          : undefined,
        lastSyncAt: new Date(),
        lastSeenAt: new Date(),
      };
      const computed = computeAccountStatus({
        status: accountData.status,
        paymentStatus: accountData.paymentStatus,
        billingRemainingDays,
        lastSyncAt: accountData.lastSyncAt,
      });

      const account = await prisma.googleAdsAccount.upsert({
        where: { cid },
        update: { ...accountData, computedStatus: computed },
        create: { cid, ...accountData, computedStatus: computed },
      });
      upsertedAccounts++;

      if (
        accountData.balanceAmount != null ||
        accountData.currentThresholdAmount != null ||
        accountData.totalSpendAmount != null
      ) {
        await prisma.billingSnapshot.create({
          data: {
            accountId: account.id,
            balanceAmount: accountData.balanceAmount,
            currentThresholdAmount: accountData.currentThresholdAmount,
            hiddenLimitAmount: accountData.hiddenLimitAmount,
            totalSpendAmount: accountData.totalSpendAmount,
            paymentMethodType: accountData.paymentMethodType,
            paymentMethodLast4: accountData.paymentMethodLast4,
            paymentStatus: accountData.paymentStatus,
            billingDate: accountData.billingDate,
          },
        });
      }

      const campaigns = Array.isArray(item.campaigns) ? item.campaigns : [];
      const today = new Date().toISOString().slice(0, 10);
      const existingNames = new Set(
        (await prisma.campaign.findMany({ where: { accountId: account.id }, select: { campaignName: true } }))
          .map((c) => c.campaignName),
      );
      const newCampaignIds = new Set<number>();
      for (const c of campaigns) {
        const campaignName = str(c.campaignName);
        if (!campaignName) continue;
        const campaignData = {
          campaignId: str(c.campaignId),
          status: str(c.status),
          budgetAmount: num(c.budgetAmount),
          currency: str(c.currency) || accountData.currency,
          clicks: num(c.clicks),
          impressions: num(c.impressions),
          ctr: num(c.ctr),
          avgCpc: num(c.avgCpc),
          cost: num(c.cost),
          actualCost: num(c.actualCost ?? c.cost),
          lastUpdatedAt: new Date(),
        };
        const campaign = await prisma.campaign.upsert({
          where: { accountId_campaignName: { accountId: account.id, campaignName } },
          update: campaignData,
          create: { accountId: account.id, campaignName, ...campaignData },
        });
        upsertedCampaigns++;
        if (!existingNames.has(campaignName)) newCampaignIds.add(campaign.id);
        await prisma.campaignDailyMetric.upsert({
          where: { campaignId_date: { campaignId: campaign.id, date: today } },
          update: {
            clicks: campaignData.clicks ?? undefined,
            impressions: campaignData.impressions ?? undefined,
            ctr: campaignData.ctr ?? undefined,
            avgCpc: campaignData.avgCpc ?? undefined,
            cost: campaignData.cost ?? undefined,
            actualCost: campaignData.actualCost ?? undefined,
            budgetAmount: campaignData.budgetAmount ?? undefined,
            currency: campaignData.currency ?? undefined,
          },
          create: {
            campaignId: campaign.id,
            date: today,
            clicks: campaignData.clicks,
            impressions: campaignData.impressions,
            ctr: campaignData.ctr,
            avgCpc: campaignData.avgCpc,
            cost: campaignData.cost,
            actualCost: campaignData.actualCost,
            budgetAmount: campaignData.budgetAmount,
            currency: campaignData.currency,
          },
        });
      }

      await prisma.syncLog.create({
        data: {
          deviceId,
          cid,
          source: item.source || body.source,
          status: 'OK',
          recordsReceived: 1 + campaigns.length,
        },
      });

      emitEvent({ type: 'sync-received', cid, deviceId, recordsReceived: 1 + campaigns.length });

      try {
        await evaluateAccount(account.id, { cid, newCampaignIds });
      } catch (err) {
        errors.push(`alert-engine ${cid}: ${(err as Error).message}`);
      }
    } catch (err) {
      errors.push(`item ${cid}: ${(err as Error).message}`);
      await prisma.syncLog.create({
        data: { deviceId, cid, source: item.source, status: 'ERROR', errorMessage: (err as Error).message },
      }).catch(() => {});
    }
  }

  return { upsertedAccounts, upsertedCampaigns, errors };
}
