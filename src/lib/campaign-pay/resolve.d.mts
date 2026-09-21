// TS type sidecar for resolve.mjs. Canonical logic lives in the .mjs (Node ESM
// tests do not bundle TS — same rationale as formulas.d.mts). K-CAMPAIGN-PAY
// kỳ 5 · D452. 🟥 No `.ts` sibling of this basename (ARCH §5 BẪY 8e).

/** A campaign's free-form status as stored (verbatim from Google Ads sync). */
export type CampaignStatus = string | null | undefined;

/** Minimal campaign shape for enabled-counting. */
export type CampaignStatusRow = {
  accountId: number;
  status: CampaignStatus;
};

/** Campaign shape for per-campaign resolution (adds the row id). */
export type CampaignRow = {
  id: number;
  accountId: number;
  status: CampaignStatus;
};

/** A CID's frozen USD money. null = never synced (X-13 '—'); a number incl. 0
 *  = real. 🟥 null ≠ 0 (D142) — preserved end-to-end, never coalesced. */
export type AccountMoney = {
  netCostUsd: number | null;
  paymentsTotalUsd: number | null;
};

/** Resolved per-campaign money — null = not this campaign's number ⇒ UI '—'. */
export type ResolvedCampaignPay = {
  totalPayUsd: number | null;
  totalBonusUsd: number | null;
};

export const isEnabledStatus: (status: CampaignStatus) => boolean;

export const countEnabledByAccount: (
  campaigns: ReadonlyArray<CampaignStatusRow>,
) => Map<number, number>;

export const resolveCampaignPay: (input: {
  status: CampaignStatus;
  enabledCountForAccount: number;
  netCostUsd: number | null;
  paymentsTotalUsd: number | null;
}) => ResolvedCampaignPay;

export const resolveCampaignPayByCampaign: (input: {
  campaigns: ReadonlyArray<CampaignRow>;
  moneyByAccount: ReadonlyMap<number, AccountMoney>;
}) => Map<number, ResolvedCampaignPay>;

export const bonusIsDash: (totalBonusUsd: number | null) => boolean;
