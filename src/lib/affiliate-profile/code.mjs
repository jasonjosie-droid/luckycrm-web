// K-AFFPROFILE-MODEL M2 · 2026-09-13 · D436 (Jason phán post-M1 outcome probe)
// SUPERSEDES M1's 3-letter-initials default. Two decisions:
//   (1) OWNER PREFIX (unique per owner across the SYSTEM): fullname NAME-FORM —
//       initials-of-all-but-last-word concatenated with the full last word,
//       uppercased, diacritics stripped. "Nguyễn Văn Minh" → "NVMINH".
//       Single-word name → the word uppercased. Widen with a numeric suffix
//       on SYSTEM collision (NVMINH · NVMINH2 · NVMINH3 …).
//   (2) PER-OWNER SEQUENCE (2-digit, monotonic, never reused).
// Every rendered code carries the owner name beside it (D413) — that's a UI
// concern, not this file's; here we only build "<prefix>-<nn>".
//
// R-M3 UPDATED per D436 (2026-09-13 · Jason 13/09 post-M1 outcome probe):
//   candidate[0] = <initials-of-all-but-last><FULL_LAST_WORD>, upper, no
//                  diacritics (Nguyễn Văn Minh → NVMINH · John Smith → JSMITH)
//   candidate[1..N] = if collision → append integer suffix (NVMINH2, NVMINH3, …)
//   The M1 3-letter-initials default (NVM) is retired; older kỳ context files
//   still mention "NVM-01" — those are historical examples pre-D436.
//
// Purity: no I/O. Door layer passes `existing` — snapshot of all AffiliateProfile
// rows in the system (profileCode + ownerUserId + fullName). No DB helper here
// (D275: pure logic lives in sidecar, DB access in server-only wrapper).
//
// Guard tests (kt-affprofile-code.test.mjs) prove:
//   • distinct owners same name-form → widening triggers deterministically
//   • same owner → prefix reused, seq monotonic
//   • diacritics stripped (Nguyễn → NGUYEN, Đăng → DANG)

const DIACRITICS = /[̀-ͯ]/g;

// Strip Vietnamese diacritics + normalize to A-Z. Handles đ/Đ → d/D explicitly.
function stripDiacritics(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

// Uppercase A-Z only from a string.
function upperAscii(s) {
  return stripDiacritics(s).toUpperCase().replace(/[^A-Z]/g, '');
}

// Titlecase A-Z with first letter capitalized (Minh from "minh").
function titleAscii(s) {
  const u = stripDiacritics(s).replace(/[^A-Za-z]/g, '');
  if (!u) return '';
  return u.charAt(0).toUpperCase() + u.slice(1).toLowerCase();
}

// Split fullName into words A-Z (Nguyễn Văn Minh → ['Nguyen', 'Van', 'Minh']).
function words(fullName) {
  return String(fullName || '')
    .split(/\s+/)
    .map(titleAscii)
    .filter((w) => w.length > 0);
}

/**
 * Compute the D436 name-form for a fullName: initials of all-but-last-word
 * concatenated with the full last word, uppercased with diacritics stripped.
 * Single-word name → the word uppercased. Empty → "XX".
 *   "Nguyễn Văn Minh" → "NVMINH"
 *   "John Smith"      → "JSMITH"
 *   "Mary Jane Watson"→ "MJWATSON"
 *   "Đăng"            → "DANG"
 * @param {string} fullName
 * @returns {string}
 */
export function nameFormOf(fullName) {
  const ws = words(fullName);
  if (ws.length === 0) return 'XX';
  if (ws.length === 1) return ws[0].toUpperCase();
  const initials = ws.slice(0, -1).map((w) => w.charAt(0)).join('').toUpperCase();
  return initials + ws[ws.length - 1].toUpperCase();
}

/**
 * Build candidate prefix chain for a given fullName (D436). Default = name-form
 * (NVMINH for "Nguyễn Văn Minh"). On SYSTEM collision → append integer suffix
 * (NVMINH · NVMINH2 · NVMINH3 …). Chain length caps at 100 (safety) — never
 * reached in practice.
 * @param {string} fullName
 * @param {number} maxWide
 * @returns {string[]}
 */
export function buildPrefixCandidates(fullName, maxWide = 100) {
  const base = nameFormOf(fullName);
  const chain = [base];
  for (let i = 2; i <= maxWide; i++) chain.push(`${base}${i}`);
  return chain;
}

/**
 * Given the system-wide snapshot, return the prefix a particular ownerUserId
 * should use. Deterministic:
 *   • If ownerUserId already has any profile, reuse the prefix of the first row.
 *   • Else scan candidate chain; skip any prefix another owner already holds.
 * @param {object} args
 * @param {string} args.fullName
 * @param {number} args.ownerUserId
 * @param {Array<{profileCode: string, ownerUserId: number, fullName: string}>} args.existing
 * @returns {string}
 */
export function prefixForOwner({ fullName, ownerUserId, existing }) {
  // First, look for a prefix this owner already uses.
  for (const row of existing) {
    if (row.ownerUserId === ownerUserId) {
      const p = extractPrefix(row.profileCode);
      if (p) return p;
    }
  }
  // Build a set of prefixes claimed by OTHER owners.
  const claimed = new Set();
  for (const row of existing) {
    if (row.ownerUserId !== ownerUserId) {
      const p = extractPrefix(row.profileCode);
      if (p) claimed.add(p);
    }
  }
  const chain = buildPrefixCandidates(fullName);
  for (const cand of chain) {
    if (!claimed.has(cand)) return cand;
  }
  throw new Error(`prefixForOwner: exhausted candidate chain for owner=${ownerUserId}`);
}

/**
 * Return the "<prefix>" portion of a code "<prefix>-<nn>".
 * Returns null when the input is malformed.
 * @param {string} code
 * @returns {string | null}
 */
export function extractPrefix(code) {
  if (typeof code !== 'string') return null;
  const dash = code.lastIndexOf('-');
  if (dash <= 0) return null;
  return code.slice(0, dash);
}

/**
 * Return the numeric seq portion of a code "<prefix>-<nn>", or 0 on malform.
 * @param {string} code
 * @returns {number}
 */
export function extractSeq(code) {
  if (typeof code !== 'string') return 0;
  const dash = code.lastIndexOf('-');
  if (dash < 0) return 0;
  const n = Number(code.slice(dash + 1));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Generate the next profile code for an owner. Full recipe D413:
 *   1. Resolve prefix (owner's existing prefix, else widen against system).
 *   2. Compute next seq per-owner (max(existing seq for this owner) + 1).
 *   3. Return "<prefix>-<nn>" (nn zero-padded, 2 digits, widens to 3+ at 100).
 * @param {object} args
 * @param {string} args.fullName
 * @param {number} args.ownerUserId
 * @param {Array<{profileCode: string, ownerUserId: number, fullName: string}>} args.existing
 * @returns {string}
 */
export function generateProfileCode({ fullName, ownerUserId, existing }) {
  const prefix = prefixForOwner({ fullName, ownerUserId, existing });
  let maxSeq = 0;
  for (const row of existing) {
    if (row.ownerUserId === ownerUserId && extractPrefix(row.profileCode) === prefix) {
      const s = extractSeq(row.profileCode);
      if (s > maxSeq) maxSeq = s;
    }
  }
  const nextSeq = maxSeq + 1;
  const padded = nextSeq < 100 ? String(nextSeq).padStart(2, '0') : String(nextSeq);
  return `${prefix}-${padded}`;
}
