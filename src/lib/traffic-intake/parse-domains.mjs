// K-TRAFFIC-V2-INTAKE-α · D148 nhà chung · domain parse + dedup helper.
// AMENDMENT_α §OVERRIDE-D. `.mjs` + `.d.mts` sidecar per ARCH §5 8e (testable helper).
//   - Splits on newline or comma.
//   - Trims whitespace; drops empties.
//   - Validates with isValidDomain (RFC 1035-ish + max 253 chars, LDH labels 1..63).
//   - Dedups by lowercase KEY while preserving first-seen casing.
//   - Empty/invalid input returns []; never throws.

const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const DOMAIN_RE = new RegExp(`^(?=.{1,253}$)(?:${LABEL}\\.)+[a-z]{2,63}$`, 'i');

export function isValidDomain(s) {
  if (typeof s !== 'string') return false;
  const t = s.trim();
  if (t.length === 0 || t.length > 253) return false;
  return DOMAIN_RE.test(t);
}

export function parseDomains(input) {
  if (typeof input !== 'string' || input.length === 0) return [];
  const seen = new Set();
  const out = [];
  for (const chunk of input.split(/\r?\n|,/)) {
    const t = chunk.trim();
    if (t.length === 0) continue;
    if (!isValidDomain(t)) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}
