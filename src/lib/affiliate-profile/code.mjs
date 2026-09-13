// K-AFFPROFILE-MODEL M1 · 2026-09-13 · D400/D413 · R-M3 widening
// Profile code generator — pure. Two decisions:
//   (1) OWNER PREFIX (unique per owner across the SYSTEM): initials of fullName
//       (max 3 letters), widened when another owner already holds the prefix.
//   (2) PER-OWNER SEQUENCE (2-digit, monotonic, never reused).
// Every rendered code carries the owner name beside it (D413) — that's a UI
// concern, not this file's; here we only build "<prefix>-<nn>".
//
// R-M3 widening chain (Master 2 ruling · Jason may override):
//   candidate[0] = initials of fullName words, upper, no diacritics (NVM)
//   candidate[1] = if collision → last-of-initials + first name form (NVMinh)
//   candidate[2..N] = if still colliding → append two-digit owner-index
//
// Purity: no I/O. Door layer passes `existing` — snapshot of all AffiliateProfile
// rows in the system (profileCode + ownerUserId + fullName). No DB helper here
// (D275: pure logic lives in sidecar, DB access in server-only wrapper).
//
// Guard tests (kt-affprofile-code.test.mjs) prove:
//   • distinct owners same initials → widening triggers deterministically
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
 * Build candidate prefix chain for a given fullName. Widens on collision:
 *   [initials, initialsMinusLast + FirstName, ...that + indexN]
 * Where "initials" = first letter of each word (max 4), and FirstName = first
 * word. Chain length caps at 20 (safety) — never reached in practice.
 * @param {string} fullName
 * @param {number} maxWide
 * @returns {string[]}
 */
export function buildPrefixCandidates(fullName, maxWide = 20) {
  const ws = words(fullName);
  if (ws.length === 0) return ['XX'];
  const initials = ws.map((w) => w.charAt(0)).join('').slice(0, 4).toUpperCase();
  const nameForm = ws.length >= 2
    ? ws.slice(0, -1).map((w) => w.charAt(0)).join('').toUpperCase() + ws[ws.length - 1]
    : ws[0].toUpperCase();
  const chain = [initials, nameForm];
  for (let i = 1; i <= maxWide; i++) {
    chain.push(`${nameForm}${i}`);
  }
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
