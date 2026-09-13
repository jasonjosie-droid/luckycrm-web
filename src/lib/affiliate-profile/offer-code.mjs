// K-AFFPROFILE-MODEL M1 · 2026-09-13 · D402/D418 · R-M3 widening
// Offer Code generator — pure. D418 shape: prefix-only (no sequence), one row
// per rootDomain in the global OfferDomainPrefix registry (workspace-agnostic,
// registry holds nothing else — D418 GUARD "registry row carrying workspace data
// = LẬU"). Widens 3→4 letters on prefix collision (R-M3).
//
// Recipe per D418:
//   • Consonant-lead extraction: strip vowels except when the label starts with
//     one (e.g. "everbee" → EVB; "amazon" → AMZ). Take first 3 letters.
//   • Collision → widen to 4 letters ("EVB" busy → "EVBE").
//   • Deeper collisions → widen with next label letter, then error.
//
// Purity: no I/O. Door calls prisma.offerDomainPrefix.findMany() and passes the
// snapshot; if the rootDomain already has a row, use its `code` verbatim.

const VOWELS = new Set(['A', 'E', 'I', 'O', 'U', 'Y']);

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
 * Build a chain of candidate prefixes for a domain. widen 3→4→5 letters using
 * consonant-lead extraction; final fallback = raw label truncated to 8.
 * @param {string} rootDomain
 * @returns {string[]}
 */
export function buildOfferPrefixCandidates(rootDomain) {
  const label = rootLabelOf(rootDomain);
  if (!label) return ['XXX'];
  const letters = label.toUpperCase().replace(/[^A-Z]/g, '').split('');
  if (letters.length === 0) return ['XXX'];

  // Consonants-first with the leading letter always kept, then next consonants.
  const consonantsInOrder = [];
  consonantsInOrder.push(letters[0]); // Keep the first letter even if vowel.
  for (let i = 1; i < letters.length; i++) {
    if (!VOWELS.has(letters[i])) consonantsInOrder.push(letters[i]);
  }
  // Add all remaining letters (including vowels) as tie-break widening feed.
  for (let i = 1; i < letters.length; i++) {
    if (VOWELS.has(letters[i])) consonantsInOrder.push(letters[i]);
  }

  const chain = [];
  for (let take = 3; take <= Math.min(8, consonantsInOrder.length); take++) {
    chain.push(consonantsInOrder.slice(0, take).join(''));
  }
  // If label had <3 chars total, pad with letters as-is.
  if (letters.length < 3) {
    chain.unshift(letters.join('').padEnd(3, 'X'));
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
