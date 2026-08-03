// Money-input validation helpers — always run untrusted numeric payloads
// (from POST/PATCH bodies) through these before persisting to Decimal columns.
// Negative or non-finite amounts silently propagate through cash-flow rollups
// and can invert net balances (e.g. a negative "expense" would INCREASE reported
// treasury balance instead of decreasing it).

/**
 * Coerce and validate an incoming amount that must be strictly positive.
 * Returns the number when finite and > 0, null otherwise. Callers should treat
 * null as an invalid input and reject the request with 400.
 */
export function positiveAmount(raw: unknown): number | null {
  if (raw == null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  if (n <= 0) return null;
  return n;
}

/**
 * Like positiveAmount but allows zero (e.g. an optional fee that can be 0).
 * Rejects negative and non-finite inputs.
 */
export function nonNegativeAmount(raw: unknown): number | null {
  if (raw == null) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  if (n < 0) return null;
  return n;
}
