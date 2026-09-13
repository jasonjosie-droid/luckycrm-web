// K-AFFPROFILE-MODEL M2 · 2026-09-13 · D437 (Jason phán post-M1 outcome probe)
// SUPERSEDES M1's consonant-lead + 3-letter default. Offer Code generator — pure.
// D437 shape: first-4-letters of root-domain label uppercased, widen to 5/6/7/8
// on SYSTEM collision. Registry unchanged (D418 · rootDomain UNIQUE · code UNIQUE ·
// registry holds nothing else per D418 GUARD).
//
// Recipe per D437:
//   • Take rootDomain label (everbee.io → "everbee").
//   • First 4 characters uppercased: "everbee" → "EVER" · "blotato" → "BLOT" ·
//     "scispace" → "SCIS".
//   • SYSTEM collision → widen to 5 chars ("EVERB"), then 6 ("EVERBE"), then 7+.
//   • Vowel/consonant logic from M1 dropped entirely (leading vowels preserved).
//
// Purity: no I/O. Door calls prisma.offerDomainPrefix.findMany() and passes the
// snapshot; if the rootDomain already has a row, use its `code` verbatim.

/**
 * Extract the primary label from a root domain (everbee.io → "everbee").
 * @param {string} rootDomain
 * @returns {string}
 */
export function rootLabelOf(rootDomain) {
  const s = String(rootDomain || '').trim().toLowerCase();
  if (!s) return '';
  const noProtocol = s.replace(/^https?:\/\//, '').replace(/^www\./, '');
  const host = noProtocol.split('/')[0];
  const parts = host.split('.').filter((p) => p.length > 0);
  // Drop TLD (last part). If only one part, use it whole.
  const label = parts.length > 1 ? parts[0] : parts[0] || '';
  return label;
}

/**
 * Build a chain of candidate prefixes for a domain (D437). Default = first 4
 * letters of the label uppercased. Widen to 5, 6, 7, 8 chars on collision.
 * Short labels (<4 chars) pad with 'X' to 4.
 *   "everbee.io"  → ['EVER', 'EVERB', 'EVERBE', 'EVERBEE']
 *   "blotato.com" → ['BLOT', 'BLOTA', 'BLOTAT', 'BLOTATO']
 *   "scispace.com"→ ['SCIS', 'SCISP', 'SCISPA', 'SCISPAC', 'SCISPACE']
 * @param {string} rootDomain
 * @returns {string[]}
 */
export function buildOfferPrefixCandidates(rootDomain) {
  const label = rootLabelOf(rootDomain);
  if (!label) return ['XXXX'];
  const upper = label.toUpperCase().replace(/[^A-Z]/g, '');
  if (upper.length === 0) return ['XXXX'];
  if (upper.length < 4) return [upper.padEnd(4, 'X'), upper.padEnd(5, 'X'), upper.padEnd(6, 'X')];
  const chain = [];
  for (let take = 4; take <= Math.min(8, upper.length); take++) {
    chain.push(upper.slice(0, take));
  }
  return chain;
}

/**
 * Given the current OfferDomainPrefix registry snapshot, resolve the code for a
 * rootDomain. Reuse if already registered; else pick widened candidate that no
 * other rootDomain currently holds.
 * @param {object} args
 * @param {string} args.rootDomain
 * @param {Array<{rootDomain: string, code: string}>} args.existing
 * @returns {{ code: string, isNew: boolean }}
 */
export function resolveOfferCode({ rootDomain, existing }) {
  const normalized = String(rootDomain || '').trim().toLowerCase();
  if (!normalized) throw new Error('resolveOfferCode: rootDomain empty');
  for (const row of existing) {
    if (row.rootDomain === normalized) {
      return { code: row.code, isNew: false };
    }
  }
  const claimed = new Set(existing.map((r) => r.code));
  const chain = buildOfferPrefixCandidates(normalized);
  for (const cand of chain) {
    if (!claimed.has(cand)) return { code: cand, isNew: true };
  }
  throw new Error(`resolveOfferCode: exhausted candidate chain for ${normalized}`);
}

/**
 * Compose participation code from offer + profile codes (D419).
 * @param {string} offerCode
 * @param {string} profileCode
 * @returns {string}
 */
export function composeParticipationCode(offerCode, profileCode) {
  if (!offerCode || !profileCode) {
    throw new Error('composeParticipationCode: both codes required');
  }
  return `${offerCode}-${profileCode}`;
}

/**
 * Compose ref-link code from participation code + seq (D422).
 * @param {string} participationCode
 * @param {number} seq
 * @returns {string}
 */
export function composeRefLinkCode(participationCode, seq) {
  if (!participationCode) throw new Error('composeRefLinkCode: participationCode required');
  if (!Number.isFinite(seq) || seq < 1) throw new Error('composeRefLinkCode: seq must be >= 1');
  const padded = seq < 100 ? String(seq).padStart(2, '0') : String(seq);
  return `${participationCode}-L${padded}`;
}
