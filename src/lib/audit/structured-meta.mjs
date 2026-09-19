// K-MONEY-GRAIN · kỳ 4 · α (w-money-a · 2026-09-20) · K-AUDIT-META-V2 writer
//
// Structured audit-meta writer helper. Wraps `audit(session, entry, tx?)` from
// `@/lib/audit` · serialises a typed structured shape into `entry.meta` so
// downstream readers (offer-history.mjs classifier) can dual-accept both
// legacy freeform metas and structured metas without heuristics.
//
// Shape (D433 · Master 6 phán · Cách A new writes only):
//   {
//     action:  string,   // e.g. 'AFFILIATE_PROFILE.UPDATE'
//     target?: string,   // e.g. 'TTBINH-01 · Rewardful' (composite when applicable)
//     targetId?: string | number | null,
//     meta: {
//       kind: 'PROFILE' | 'ACCOUNT' | 'PARTICIPATION' | 'NETWORK_ACCOUNT'
//            | 'OFFER' | 'REFLINK' | 'COMMISSION' | 'TOPUP' | 'CASH',
//       before?: Record<string, unknown> | null,
//       after?:  Record<string, unknown> | null,
//       delta?:  Array<{ field: string, before: unknown, after: unknown }>,
//       extras?: Record<string, unknown>, // kind-specific slot (e.g. cascadedAccountIds)
//     },
//   }
//
// Backwards compat: legacy callers of `audit()` continue to work · they emit
// freeform `meta` shapes and the reader's Priority-2 legacy path handles them.
// Writer helper is ADDITIVE — never touches audit.ts signature.
//
// D148 THỪA KẾ: `import { emitStructuredAudit, computeDelta } from
//   '@/lib/audit/structured-meta'` · server-safe (imports @/lib/audit which
//   imports Prisma) · never call from client.

// `computeDelta` lives in `./delta.mjs` (pure module · no audit.ts dep · unit
// testable). Consumers wanting to compute a delta before emit import it from
// there directly — no re-export here (avoids duplicate-symbol drift atlas
// flags at src/lib/pandora).

import { audit } from '../audit';

/**
 * @typedef {'PROFILE' | 'ACCOUNT' | 'PARTICIPATION' | 'NETWORK_ACCOUNT'
 *          | 'OFFER' | 'REFLINK' | 'COMMISSION' | 'TOPUP' | 'CASH'} AuditMetaKind
 */

/**
 * @typedef {Object} AuditDelta
 * @property {string} field
 * @property {unknown} before
 * @property {unknown} after
 */

/**
 * @typedef {Object} StructuredAuditMeta
 * @property {AuditMetaKind} kind
 * @property {Record<string, unknown> | null} [before]
 * @property {Record<string, unknown> | null} [after]
 * @property {AuditDelta[]} [delta]
 * @property {Record<string, unknown>} [extras]
 */

/**
 * @typedef {Object} StructuredAuditEntry
 * @property {string} action
 * @property {string} [target]
 * @property {string | number | null} [targetId]
 * @property {StructuredAuditMeta} meta
 * @property {string | null} [ip]
 */

/**
 * @param {import('../auth').Session | null | undefined} session
 * @param {StructuredAuditEntry} entry
 * @param {unknown} [tx]
 * @returns {Promise<void>}
 */
export async function emitStructuredAudit(session, entry, tx) {
  if (!entry || typeof entry !== 'object' || !entry.meta || typeof entry.meta.kind !== 'string') {
    // Refuse malformed structured entry rather than silently emit legacy shape.
    // Callers own the shape correctness · discipline (Cách A new writes only).
    throw new Error('[emitStructuredAudit] entry.meta.kind is required');
  }
  const flat = /** @type {Record<string, unknown>} */ ({});
  flat.kind = entry.meta.kind;
  if (entry.meta.before !== undefined) flat.before = entry.meta.before;
  if (entry.meta.after !== undefined) flat.after = entry.meta.after;
  if (Array.isArray(entry.meta.delta) && entry.meta.delta.length) flat.delta = entry.meta.delta;
  if (entry.meta.extras && typeof entry.meta.extras === 'object') {
    // Spread extras at the top level of meta object so legacy readers looking
    // for meta.<key> still find the values (e.g. profileCode, networkKey).
    for (const [k, v] of Object.entries(entry.meta.extras)) {
      if (k === 'kind' || k === 'before' || k === 'after' || k === 'delta') continue;
      flat[k] = v;
    }
  }
  await audit(
    session,
    {
      action: entry.action,
      target: entry.target,
      targetId: entry.targetId,
      meta: flat,
      ip: entry.ip ?? null,
    },
    tx,
  );
}

