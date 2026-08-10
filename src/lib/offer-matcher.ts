import { prisma } from './db';
// project-cockpit · Phase C bước 14b — MỘT nguồn chuẩn hoá domain. Trước đây
// có 2 bản (offer-matcher::normalizeDomain + import-research-sheet::normDomain
// + topads-ref::normDomain) — nợ kỹ thuật D7 đã ghi lại. Đường ghi thứ 4 quên
// strip là lọt lưới partial unique index.
import { normalizeDomain } from './domain-normalize.mjs';

// Auto-match Campaign → AffiliateOffer.
//
// Match strategies (highest confidence first):
//   Strategy 1: Campaign.primaryDomain === AffiliateOffer.landingDomain (conf 95)
//   Strategy 2: Campaign name contains offer name (case-insensitive, min 4 chars) (conf 70)
//   Strategy 3: Auto-create AffiliateOffer from Campaign.primaryDomain (conf 50)
//
// Existing manual matches (matchSource='manual') NEVER overwritten.

export type MatchResult = {
  scanned: number;
  matched: number;
  autoCreated: number;
  skipped: number;
  errors: string[];
};

export async function matchAllCampaigns(opts: { workspaceId?: number | null; rematchAll?: boolean } = {}): Promise<MatchResult> {
  const result: MatchResult = { scanned: 0, matched: 0, autoCreated: 0, skipped: 0, errors: [] };

  // Load candidate campaigns (unmatched, or all if rematchAll)
  const where: Record<string, unknown> = {};
  if (opts.workspaceId != null) {
    where.account = { workspaceId: opts.workspaceId };
  }
  if (!opts.rematchAll) {
    where.offerMap = null;
  }

  const campaigns = await prisma.campaign.findMany({
    where,
    select: {
      id: true,
      campaignName: true,
      primaryDomain: true,
      account: { select: { workspaceId: true, currency: true } },
      offerMap: { select: { id: true, matchSource: true } },
    },
  });

  // Load offer catalog (used for name substring match)
  const offers = await prisma.affiliateOffer.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, offerName: true, landingDomain: true, workspaceId: true, defaultCurrency: true },
  });
  const offerByDomain = new Map<string, typeof offers[0]>();
  for (const o of offers) {
    const d = normalizeDomain(o.landingDomain);
    if (d) offerByDomain.set(d, o);
  }

  for (const c of campaigns) {
    result.scanned++;

    // Preserve manual matches
    if (c.offerMap && c.offerMap.matchSource === 'manual' && !opts.rematchAll) {
      result.skipped++;
      continue;
    }

    let matchedOfferId: number | null = null;
    let confidence = 0;

    // Strategy 1: domain exact match
    const dom = normalizeDomain(c.primaryDomain);
    if (dom) {
      const o = offerByDomain.get(dom);
      if (o && (o.workspaceId === c.account.workspaceId || o.workspaceId == null)) {
        matchedOfferId = o.id;
        confidence = 95;
      }
    }

    // Strategy 2: name substring match (min 4 char)
    if (!matchedOfferId && c.campaignName) {
      const nameLower = c.campaignName.toLowerCase();
      for (const o of offers) {
        if (o.workspaceId !== c.account.workspaceId && o.workspaceId != null) continue;
        const on = o.offerName.toLowerCase().trim();
        if (on.length >= 4 && nameLower.includes(on)) {
          matchedOfferId = o.id;
          confidence = 70;
          break;
        }
      }
    }

    // Strategy 3: auto-create from primaryDomain (only if we have one)
    if (!matchedOfferId && dom) {
      try {
        const created = await prisma.affiliateOffer.create({
          data: {
            workspaceId: c.account.workspaceId,
            offerName: dom, // domain as fallback name
            landingDomain: dom,
            defaultCurrency: c.account.currency || 'USD',
            payoutModel: 'CPA',
            status: 'ACTIVE',
          },
        });
        matchedOfferId = created.id;
        confidence = 50;
        result.autoCreated++;
        offers.push({
          id: created.id,
          offerName: created.offerName,
          landingDomain: created.landingDomain,
          workspaceId: created.workspaceId,
          defaultCurrency: created.defaultCurrency,
        });
        offerByDomain.set(dom, offers[offers.length - 1]);
      } catch (err) {
        result.errors.push(`campaign ${c.id}: create offer failed - ${(err as Error).message}`);
      }
    }

    if (matchedOfferId) {
      try {
        await prisma.campaignOfferMap.upsert({
          where: { campaignId: c.id },
          create: {
            campaignId: c.id,
            affiliateOfferId: matchedOfferId,
            matchConfidence: confidence,
            matchSource: 'auto',
          },
          update: {
            affiliateOfferId: matchedOfferId,
            matchConfidence: confidence,
            matchSource: 'auto',
          },
        });
        result.matched++;
      } catch (err) {
        result.errors.push(`campaign ${c.id}: upsert map failed - ${(err as Error).message}`);
      }
    } else {
      result.skipped++;
    }
  }

  return result;
}

// Manual override — user changes campaign's offer via UI.
export async function manualMatchCampaign(campaignId: number, affiliateOfferId: number, userId?: number) {
  return prisma.campaignOfferMap.upsert({
    where: { campaignId },
    create: {
      campaignId,
      affiliateOfferId,
      matchConfidence: 100,
      matchSource: 'manual',
    },
    update: {
      affiliateOfferId,
      matchConfidence: 100,
      matchSource: 'manual',
    },
  });
}
