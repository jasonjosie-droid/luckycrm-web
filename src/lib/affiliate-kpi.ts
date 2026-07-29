// Affiliate KPI compute functions — pure formulas, no DB touch.
// Reference: MASTER_SPEC_LKCRM_v1.md §6.3 KPI formulas.
//
// Design notes:
// - All inputs accept number | Decimal | null | undefined via num() coercion.
// - Guard divide-by-zero: return null instead of NaN/Infinity for downstream safety.
// - Return null when data insufficient — dashboard render "—" fallback.

import { num } from './format';
import type { Numeric } from './format';

// ─────────────────────────────────────────────────────────────────
// Layer 1 — Traffic health (no commission required)
// ─────────────────────────────────────────────────────────────────

/** CTR z-score vs 14-day baseline. |z|>2.5 = anomaly. */
export function ctrDeviation(todayCtr: Numeric, baselineMean: Numeric, baselineStddev: Numeric): number | null {
  const t = num(todayCtr);
  const m = num(baselineMean);
  const s = num(baselineStddev);
  if (s === 0) return null;
  return (t - m) / s;
}

/** CPC z-score vs baseline — flag đấu giá bất thường. */
export function cpcDeviation(todayCpc: Numeric, baselineMean: Numeric, baselineStddev: Numeric): number | null {
  const t = num(todayCpc);
  const m = num(baselineMean);
  const s = num(baselineStddev);
  if (s === 0) return null;
  return (t - m) / s;
}

/** Spend velocity = today_spend / rolling_7d_avg. >2.0 = burst, <0.3 = throttle. */
export function spendVelocity(todayCost: Numeric, avg7dCost: Numeric): number | null {
  const t = num(todayCost);
  const a = num(avg7dCost);
  if (a === 0) return null;
  return t / a;
}

/** Budget pacing = actual / expected. >1.2 = overspend, <0.8 = underspend. */
export function budgetPacing(actualToday: Numeric, budgetDaily: Numeric, elapsedHours: number): number | null {
  const a = num(actualToday);
  const b = num(budgetDaily);
  if (b === 0 || elapsedHours <= 0) return null;
  const expected = b * (elapsedHours / 24);
  if (expected === 0) return null;
  return a / expected;
}

/** Wasted spend % — cost trên paused/removed campaigns. */
export function wastedSpendPct(
  campaigns: Array<{ cost: Numeric; status: string | null }>,
): number | null {
  let wasted = 0;
  let total = 0;
  for (const c of campaigns) {
    const cost = num(c.cost);
    total += cost;
    if (c.status === 'PAUSED' || c.status === 'REMOVED' || c.status === 'DISABLED') {
      wasted += cost;
    }
  }
  if (total === 0) return null;
  return (wasted / total) * 100;
}

/** Top-N domain concentration (0-1). Higher = riskier concentration. */
export function domainConcentration(
  bySpend: Array<{ domain: string; cost: Numeric }>,
  topN = 3,
): number | null {
  if (bySpend.length === 0) return null;
  const sorted = [...bySpend].sort((a, b) => num(b.cost) - num(a.cost));
  const total = sorted.reduce((s, r) => s + num(r.cost), 0);
  if (total === 0) return null;
  const topSum = sorted.slice(0, topN).reduce((s, r) => s + num(r.cost), 0);
  return topSum / total;
}

// ─────────────────────────────────────────────────────────────────
// Layer 2 — Commission-driven KPIs
// ─────────────────────────────────────────────────────────────────

/** Effective CPA = spend / commission_count. */
export function effectiveCpa(spend: Numeric, commissionCount: number): number | null {
  const s = num(spend);
  if (commissionCount === 0) return null;
  return s / commissionCount;
}

/** EPC = commission / clicks. Standard affiliate metric. */
export function epc(commission: Numeric, clicks: Numeric): number | null {
  const c = num(clicks);
  if (c === 0) return null;
  return num(commission) / c;
}

/** P&L margin = (commission - spend) / commission. Negative = losing. */
export function pnlMargin(commission: Numeric, spend: Numeric): number | null {
  const c = num(commission);
  if (c === 0) return null;
  return (c - num(spend)) / c;
}

/** Payback ratio = commission / spend. > 1.0 = profitable. */
export function paybackRatio(commission: Numeric, spend: Numeric): number | null {
  const s = num(spend);
  if (s === 0) return null;
  return num(commission) / s;
}

/** Break-even CPC = expected_payout × estimated_CVR. */
export function breakEvenCpc(payout: Numeric, estimatedCvr: Numeric): number | null {
  const p = num(payout);
  const cvr = num(estimatedCvr);
  if (p <= 0 || cvr <= 0) return null;
  return p * cvr;
}

/** Hit rate = profitable campaigns / total active. */
export function hitRate(
  campaigns: Array<{ commission: Numeric; spend: Numeric; status: string | null }>,
): number | null {
  const active = campaigns.filter((c) => c.status !== 'PAUSED' && c.status !== 'REMOVED');
  if (active.length === 0) return null;
  const profitable = active.filter((c) => num(c.commission) > num(c.spend)).length;
  return profitable / active.length;
}

// ─────────────────────────────────────────────────────────────────
// Layer 3 — Blended / cross-currency
// ─────────────────────────────────────────────────────────────────

/** Offer blended ROI = Σ commission across all campaigns / Σ spend. */
export function offerBlendedRoi(
  entries: Array<{ commission: Numeric; spend: Numeric }>,
): number | null {
  const totalCommission = entries.reduce((s, e) => s + num(e.commission), 0);
  const totalSpend = entries.reduce((s, e) => s + num(e.spend), 0);
  if (totalSpend === 0) return null;
  return totalCommission / totalSpend;
}

/** Convert amount to USD via conversion rate from awsm blob. */
export function toUsd(amount: Numeric, convRateToUsd: Numeric): number | null {
  const a = num(amount);
  const r = num(convRateToUsd);
  if (r <= 0) return null;
  return a * r;
}

// ─────────────────────────────────────────────────────────────────
// Layer 4 — Anomaly severity classification
// ─────────────────────────────────────────────────────────────────

export type AnomalySeverity = 'INFO' | 'WATCH' | 'ACTION' | 'URGENT';

/** Convert z-score to severity band per MASTER_SPEC §6.3. */
export function zToSeverity(zScore: number | null): AnomalySeverity {
  if (zScore == null) return 'INFO';
  const abs = Math.abs(zScore);
  if (abs >= 5.0) return 'URGENT';
  if (abs >= 3.5) return 'ACTION';
  if (abs >= 2.5) return 'WATCH';
  return 'INFO';
}

// ─────────────────────────────────────────────────────────────────
// Bulk KPI compute — for report endpoints
// ─────────────────────────────────────────────────────────────────

export type CampaignRow = {
  campaignId: number;
  campaignName: string;
  primaryDomain: string | null;
  status: string | null;
  clicks: Numeric;
  impressions: Numeric;
  cost: Numeric;
  ctr: Numeric;
  avgCpc: Numeric;
  currency: string | null;
  convRateUsd: Numeric;
  commission: Numeric;
  commissionCount: number;
};

export type CampaignKpi = {
  campaignId: number;
  campaignName: string;
  primaryDomain: string | null;
  clicks: number;
  impressions: number;
  cost: number;
  costUsd: number | null;
  ctr: number;
  avgCpc: number;
  commission: number;
  commissionUsd: number | null;
  epc: number | null;
  effectiveCpa: number | null;
  pnlMargin: number | null;
  paybackRatio: number | null;
  currency: string | null;
  profitable: boolean;
};

export function computeCampaignKpi(r: CampaignRow): CampaignKpi {
  const cost = num(r.cost);
  const commission = num(r.commission);
  const clicks = Math.round(num(r.clicks));
  const costUsd = toUsd(cost, r.convRateUsd);
  const commissionUsd = toUsd(commission, r.convRateUsd);
  return {
    campaignId: r.campaignId,
    campaignName: r.campaignName,
    primaryDomain: r.primaryDomain,
    clicks,
    impressions: Math.round(num(r.impressions)),
    cost,
    costUsd,
    ctr: num(r.ctr),
    avgCpc: num(r.avgCpc),
    commission,
    commissionUsd,
    epc: epc(commission, clicks),
    effectiveCpa: effectiveCpa(cost, r.commissionCount),
    pnlMargin: pnlMargin(commission, cost),
    paybackRatio: paybackRatio(commission, cost),
    currency: r.currency,
    profitable: commission > cost && cost > 0,
  };
}
