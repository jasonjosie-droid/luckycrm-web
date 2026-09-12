// K-TRAFFIC-V2-HF-γ · γ-04 · Map AffiliateOffer stored fields → EnrichmentRow shape.
//
// Purpose: compact-mode ProfileTab CẤM auto-fetch on mount (cost concern).
// Server-cửa panel.server.tsx reads offer stored fields (populated via γ Apply
// write-back) and hands panel.client an `initialEnrichment` row so the panel
// mounts in `ready` state — the Refetch button remains the only trigger for
// a fresh provider call (which burns credits).
//
// Hàm THUẦN — no I/O. Input là subset AffiliateOffer đã Prisma-selected.

import type { EnrichmentRow } from '@/components/enrichment/columns';
import type { NormalizedResult } from '@/lib/enrich/provider';
import type { CommissionInfo } from '@/lib/parsers/affiliate-policy';

// AffiliateOffer.payoutModel is `String @default("CPA")` — free-form free text.
// CommissionInfo.type is a closed union — coerce unknown model strings to ''.
function coerceCommissionType(model: string | null | undefined): CommissionInfo['type'] {
  if (model === 'lifetime' || model === 'recurring' || model === 'onetime') return model;
  return '';
}

export interface OfferEnrichmentInput {
  trafficMonthly: number | null | undefined;
  affiliateNetwork: string | null | undefined;
  payoutTerms: string | null | undefined;
  commissionPct: { toString(): string } | number | null | undefined;
  minPay: { toString(): string } | number | null | undefined;
  payoutModel: string | null | undefined;
}

function toStringOrEmpty(v: OfferEnrichmentInput['commissionPct']): string {
  if (v == null) return '';
  return typeof v === 'string' ? v : v.toString();
}

/**
 * Build a partial-but-typed EnrichmentRow from AffiliateOffer stored fields.
 * Fields not persisted on the offer are filled with safe defaults (empty
 * string / null / 0) so the panel renders `—` via existing fallbackDash
 * semantics — no auto-fetch triggered.
 */
export function mapOfferToEnrichmentRow(
  domain: string,
  offer: OfferEnrichmentInput,
): EnrichmentRow {
  const monthlyVisits = offer.trafficMonthly ?? null;
  const enrichment: NormalizedResult = {
    domain,
    provider: 'sitedata-goany',
    metrics: {
      monthlyVisits,
      bounceRate: null,
      pagesPerVisit: null,
      visitDuration: null,
      globalRank: null,
      countryRank: null,
      category: null,
    },
    extended: {
      topCountries: [],
      topKeywords: [],
      monthlyTrend: {},
      domainRating: null,
      backlinkCount: null,
      referringDomains: null,
    },
    trend: { trend: 'Insufficient', growth: 0, months: 0 },
    sources: {
      direct: null,
      searchOrganic: null,
      searchPaid: null,
      social: null,
      referrals: null,
      mail: null,
      displayAds: null,
      genAI: null,
      affiliate: null,
    },
    fetchedAt: '',
    creditSpent: 0,
  };

  return {
    domain,
    enrichment,
    adsAdvertiserCount: 0,
    adsCreativeCount: 0,
    network: offer.affiliateNetwork ?? null,
    netPayout: offer.payoutTerms ?? '',
    minPay: toStringOrEmpty(offer.minPay),
    commission: {
      type: coerceCommissionType(offer.payoutModel),
      months: null,
      rate: toStringOrEmpty(offer.commissionPct),
    },
    enterprise: false,
    subscription: false,
    tc1: false,
    tc2: false,
    tc3: false,
    tc4: false,
    status: 'WATCH',
  };
}
