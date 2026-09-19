// K-MONEY-GRAIN · kỳ 4 · α (w-money-a · 2026-09-20) · HF-Bug1 · Cách B kind cascade
//
// When `PATCH /api/offers/[id]` changes an offer's `affiliateNetwork` value,
// downstream `AffiliateNetworkAccount` rows joined via `selfHostedOfferId=<id>`
// need their `networkKey` cascaded to reflect the new provider taxonomy.
//
// Semantic (Master 6 phán · EXECUTOR §4.3):
//   Case A · newNetwork resolves to the SAME provider as deriveNetworkFromProjectCode(projectCode)
//     → no-op cascade · resolver already picks new value via Priority 1 taxonomy
//     · caller emits `AFFILIATE_OFFER.NETWORK_CHANGED_NO_CASCADE` audit.
//   Case B · newNetwork resolves to a DIFFERENT provider (real cross-provider flip)
//     → updateMany `networkKey := newNetwork` on all rows with selfHostedOfferId=<id>
//     · `selfHostedOfferId` PRESERVED (join lineage stays intact for audit reads)
//     · caller emits `AFFILIATE_OFFER.NETWORK_CHANGED_CASCADE` audit with delta[].
//   Case C · newNetwork == null (offer becomes true custom self-hosted, no taxonomy)
//     → no-op cascade · caller emits `AFFILIATE_OFFER.NETWORK_CLEARED` audit.
//   Case D · oldNetwork == newNetwork (no-op PATCH)
//     → skip cascade entirely · caller does NOT emit any cascade audit.
//
// Preservation rule (D079 pre-golive · lineage-safe):
//   NEVER delete + re-insert account rows during cascade. Only UPDATE the
//   `networkKey` column. Preserve row id + credentials + selfHostedOfferId +
//   created_at. This helper does NOT touch any other column.
//
// Consumer: `src/app/api/offers/[id]/route.ts` PATCH handler. Call inside a
// `$transaction` block so both the AffiliateOffer.update and this cascade
// commit together (D91: "sửa được mà mất dấu là tệ hơn không cho sửa").
//
// D148 THỪA KẾ: `import { cascadeNetworkKindOnOfferChange } from
//   '@/lib/affiliate-offers/kind-cascade'` · pure logic + REQUIRED Prisma tx
//   param (caller owns the transaction · no fallback to root client · keeps
//   this module free of `@/lib/db` import so it runs pure under `node --test`).

import { deriveNetworkFromProjectCode } from '../affiliate-account/network-provider-map.mjs';

/**
 * @typedef {Object} CascadeInput
 * @property {number} offerId
 * @property {string | null | undefined} oldNetwork
 * @property {string | null | undefined} newNetwork
 * @property {string | null | undefined} projectCode
 * @property {unknown} tx REQUIRED Prisma transaction client. Caller MUST wrap
 *   this call in `prisma.$transaction(async (tx) => cascadeNetworkKindOnOfferChange({...,tx}))`.
 */

/**
 * @typedef {'noop' | 'cleared' | 'same-provider' | 'flipped'} CascadeOutcome
 */

/**
 * @typedef {Object} CascadeFlippedRow
 * @property {number} accountId
 * @property {string} from    Previous networkKey on that row.
 * @property {string} to      New networkKey after cascade.
 * @property {number} profileId
 */

/**
 * @typedef {Object} CascadeResult
 * @property {CascadeOutcome} cascade
 * @property {CascadeFlippedRow[]} flipped Rows updated · empty for noop/cleared/same-provider.
 */

/**
 * Cascade `AffiliateNetworkAccount.networkKey` when an offer's affiliateNetwork
 * changes. Read Case A/B/C/D at file top.
 *
 * @param {CascadeInput} input
 * @returns {Promise<CascadeResult>}
 */
export async function cascadeNetworkKindOnOfferChange(input) {
  const { offerId, oldNetwork, newNetwork, projectCode, tx } = input;

  // Case D · no-op PATCH (same value on both sides · treat null and '' as null)
  const oldNorm = normalizeNetwork(oldNetwork);
  const newNorm = normalizeNetwork(newNetwork);
  if (oldNorm === newNorm) return { cascade: 'noop', flipped: [] };

  // Case C · offer cleared to null (becomes untagged custom self-hosted)
  if (newNorm == null) {
    return { cascade: 'cleared', flipped: [] };
  }

  // Case A · new taxonomy value resolves to the same provider as the projectCode prefix
  //         (no cascade needed · Priority 1 taxonomy already picks up new value)
  const derivedProvider = deriveNetworkFromProjectCode(projectCode);
  if (typeof derivedProvider === 'string' && derivedProvider === newNorm) {
    return { cascade: 'same-provider', flipped: [] };
  }

  // Case B · real cross-provider flip · cascade to all rows joined via selfHostedOfferId
  if (tx == null) {
    throw new Error('[cascadeNetworkKindOnOfferChange] tx is required · call inside $transaction');
  }
  const client = /** @type {{ affiliateNetworkAccount: { findMany: Function, updateMany: Function } }} */ (tx);
  const affected = await client.affiliateNetworkAccount.findMany({
    where: { selfHostedOfferId: offerId },
    select: { id: true, networkKey: true, profileId: true },
  });
  if (affected.length === 0) return { cascade: 'flipped', flipped: [] };
  await client.affiliateNetworkAccount.updateMany({
    where: { selfHostedOfferId: offerId },
    data: { networkKey: newNorm },
  });
  return {
    cascade: 'flipped',
    flipped: affected.map((/** @type {{id:number,networkKey:string,profileId:number}} */ a) => ({
      accountId: a.id,
      from: a.networkKey,
      to: newNorm,
      profileId: a.profileId,
    })),
  };
}

/**
 * Normalize null · undefined · empty · whitespace-only strings to null. Keeps
 * everything else verbatim. Used to make Case D idempotent regardless of how
 * a caller passes an "empty" value.
 * @param {string | null | undefined} v
 * @returns {string | null}
 */
function normalizeNetwork(v) {
  if (v == null) return null;
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  return trimmed.length ? trimmed : null;
}
