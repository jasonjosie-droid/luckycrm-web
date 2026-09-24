// K-AOD-ε · 2026-09-14 · Offer History audit-row classifier
//
// Pure, behaviour-tested classifier that maps a landed AuditLog row (action +
// metaJson) into the six-column History-tab display: Trục (5-axis chip),
// Đối tượng (target label), Thay đổi (from → to), Biến động ($) (deltaUsd).
//
// D148 THỪA KẾ: `import { classifyAuditRow } from '@/lib/audit/offer-history'`
//   pure, no Prisma, no server-only. Any surface that renders audit rows
//   (offer history tab today · /audit-log route tomorrow) uses the same map.
//
// D433 (Jason 13/09 Q-AOD-11): parser is best-effort. Every unknown lookup
// collapses to `—` in the display; writer-side structured meta refactor is
// deferred to K-AUDIT-META-V2 (kỳ 4).
//
// §3-REV-M3.4 (Master 3 · measured 14/09): audit action prefixes are inline
// string literals in 8 route/lib files (no constants module landed at
// origin/main 3fc1b17). This classifier matches those literals directly via
// `action.startsWith(...)`. When a constants module is later minted (kỳ 4/5),
// swap import site here — consumers keep working.
//
// D045+D078 (SystemAuditLog / SYSTEM-tier): rows from SystemAuditLog table are
// NOT passed to this fn — the caller uses `prisma.auditLog` only. Nothing
// here needs to gate the SYSTEM-tier surface.

/**
 * @typedef {'overview' | 'profile' | 'ads' | 'commission' | 'cashflow' | null} Truc
 */

/**
 * Human-readable Vietnamese labels for each trục axis. Kept as a plain map
 * (not a switch) so a new axis is a one-line addition (⑥ vế ③ DỄ MỞ RỘNG).
 */
export const TRUC_LABELS = Object.freeze({
  overview: 'Tổng quan',
  profile: 'Hồ sơ',
  ads: 'Quảng cáo',
  commission: 'Hoa hồng',
  cashflow: 'Dòng tiền',
});

/**
 * Material Symbols icon slug per trục (chip prefix). Uses α-minted slugs
 * from src/components/shell/icons.tsx MSIconName union.
 */
export const TRUC_ICONS = Object.freeze({
  overview: 'dashboard',
  profile: 'contact_page',
  ads: 'campaign',
  commission: 'workspace_premium',
  cashflow: 'account_balance_wallet',
});

/**
 * CSS-class hue suffix for `.aod-audit-truc--<hue>` chip. One entry per
 * axis; a new axis = 1 css rule + 1 row here.
 */
export const TRUC_HUES = Object.freeze({
  overview: 'zinc',
  profile: 'cyan',
  ads: 'orange',
  commission: 'violet',
  cashflow: 'emerald',
});

/**
 * Truc map by action prefix. Order matters for ambiguous prefixes: the FIRST
 * match wins. Prefixes are inline string literals landed in route handlers
 * (grep-verified at 3fc1b17 · §3-REV-M3.4).
 *
 * AFFILIATE_PROFILE.HANDOVER / .RETURN → 'overview' (staff/manager assignment
 *   surfaces on cockpit STAFF panel · β territory).
 * Other AFFILIATE_PROFILE.* + PARTICIPATION.* → 'profile'.
 * REFLINK.* → 'ads' (link scope belongs to Ads tab).
 * OFFER.* → 'overview' unless the meta indicates a profile-shaped update, in
 *   which case the caller can re-classify; base row = 'overview'.
 * COMMISSION.* → 'commission'.
 * TOPUP.* / EXPENSE.* / CAMPAIGN_TOPUP.* → 'cashflow'.
 * CAMPAIGN.* → 'ads'.
 * Everything else → null (chip renders `—`).
 *
 * @param {string} action
 * @returns {Truc}
 */
function trucOfAction(action) {
  if (!action || typeof action !== 'string') return null;
  // Handover / Return → overview (STAFF panel surface). Dual-accept legacy
  // AFFILIATE_PROFILE.* prefix AND kỳ 3 PROFILE.* alias (Master 5 phán 15/09).
  if (
    action === 'AFFILIATE_PROFILE.HANDOVER' ||
    action === 'AFFILIATE_PROFILE.RETURN' ||
    action === 'PROFILE.HANDOVER' ||
    action === 'PROFILE.RETURN'
  ) return 'overview';
  // Password reveal & password set/change short-circuit → profile trục AND
  // caller renders masked (never surface plaintext · Q-84-08 · D104).
  // Classifier itself only trucs — masking happens in target/change display.
  if (
    action.startsWith('ACCOUNT.PASSWORD_') ||
    action.startsWith('AFFILIATE_NETWORK_ACCOUNT.PASSWORD_')
  ) return 'profile';
  // Kỳ 3 PROFILE.* + ACCOUNT.* branches (dual-accept: AFFILIATE_PROFILE.* /
  // AFFILIATE_NETWORK_ACCOUNT.* legacy long form still accepted).
  if (action.startsWith('AFFILIATE_PROFILE.')) return 'profile';
  if (action.startsWith('PROFILE.')) return 'profile';
  if (action.startsWith('AFFILIATE_NETWORK_ACCOUNT.')) return 'profile';
  if (action.startsWith('ACCOUNT.')) return 'profile';
  if (action.startsWith('PARTICIPATION.')) return 'profile';
  if (action.startsWith('REFLINK.')) return 'ads';
  if (action.startsWith('COMMISSION.')) return 'commission';
  if (action.startsWith('TOPUP.') || action.startsWith('CAMPAIGN_TOPUP.') || action.startsWith('EXPENSE.')) return 'cashflow';
  if (action.startsWith('CAMPAIGN.')) return 'ads';
  if (action.startsWith('OFFER.')) return 'overview';
  // K-MONEY-GRAIN · kỳ 4 · α · dual-accept AFFILIATE_OFFER.* prefix alongside
  // OFFER.* (K-AUDIT-META-V2 writer emits cascade audits with the longer form).
  if (action.startsWith('AFFILIATE_OFFER.')) return 'overview';
  return null;
}

/**
 * Return true when the classifier MUST mask target/change display for password
 * secrecy. Called by AuditTimeline renderer to swap the target cell + change
 * pair with `•••` glyphs regardless of what meta carried. D104 discipline —
 * never surface plaintext password material even when a writer regression
 * lands it in metaJson.
 *
 * @param {string} action
 * @returns {boolean}
 */
export function isPasswordMaskedAction(action) {
  if (!action || typeof action !== 'string') return false;
  return (
    action.startsWith('ACCOUNT.PASSWORD_') ||
    action.startsWith('AFFILIATE_NETWORK_ACCOUNT.PASSWORD_')
  );
}

/**
 * Parse a JSON string best-effort. Returns null on malformed input, empty
 * string, or non-object payload. Never throws.
 * @param {string | null | undefined} raw
 * @returns {Record<string, unknown> | null}
 */
function parseMeta(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return /** @type {Record<string, unknown>} */ (parsed);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * K-MONEY-GRAIN · kỳ 4 · α · K-AUDIT-META-V2 · dual-accept reader.
 *
 * Returns the STRUCTURED shape when metaJson carries a `kind: string` field
 * emitted by `emitStructuredAudit` (writer refactor kỳ 4 · Cách A new writes
 * only). Legacy rows (freeform meta with no `.kind`) return null · caller
 * falls through to the pre-existing best-effort extraction path.
 *
 * @param {Record<string, unknown> | null} meta
 * @returns {{
 *   kind: string,
 *   before: Record<string, unknown> | null,
 *   after: Record<string, unknown> | null,
 *   delta: Array<{ field: string, before: unknown, after: unknown }>,
 *   extras: Record<string, unknown>,
 * } | null}
 */
function readStructuredMeta(meta) {
  if (!meta || typeof meta !== 'object') return null;
  const rawKind = /** @type {unknown} */ (meta.kind);
  if (typeof rawKind !== 'string' || !rawKind.length) return null;
  const before = meta.before && typeof meta.before === 'object' && !Array.isArray(meta.before)
    ? /** @type {Record<string, unknown>} */ (meta.before)
    : null;
  const after = meta.after && typeof meta.after === 'object' && !Array.isArray(meta.after)
    ? /** @type {Record<string, unknown>} */ (meta.after)
    : null;
  const delta = Array.isArray(meta.delta)
    ? /** @type {Array<{ field: string, before: unknown, after: unknown }>} */ (
        meta.delta.filter((/** @type {unknown} */ d) =>
          d && typeof d === 'object' && typeof (/** @type {any} */ (d)).field === 'string'
        )
      )
    : [];
  const extras = /** @type {Record<string, unknown>} */ ({});
  for (const [k, v] of Object.entries(meta)) {
    if (k === 'kind' || k === 'before' || k === 'after' || k === 'delta') continue;
    extras[k] = v;
  }
  return { kind: rawKind, before, after, delta, extras };
}

/**
 * Convert a meta value into a printable one-line string. Numbers keep their
 * numeric form; booleans convert to `true`/`false`; objects/arrays collapse to
 * a JSON tail-cropped preview. Null-ish → null (caller renders `—`).
 * @param {unknown} v
 * @returns {string | null}
 */
function displayScalar(v) {
  if (v == null) return null;
  if (typeof v === 'string') return v.length ? v : null;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    const s = JSON.stringify(v);
    return s.length > 60 ? `${s.slice(0, 60)}…` : s;
  } catch {
    return null;
  }
}

/**
 * Best-effort extraction of a money delta (USD) from a row.
 *
 *   1. Explicit `deltaUsd` / `amountUsd` in meta.
 *   2. `amount` (native) + `currency === 'USD'` in meta.
 *   3. Signed hint from action verb (`REFUND` / `DELETE` / `PAUSE` → negative).
 *
 * Return null when nothing usable; caller renders `—`. Never invents a
 * conversion — this fn does not know FX rates. If meta only carries VND, the
 * cell stays `—` (K-MONEY-GRAIN kỳ 4 wires USD side into audit writer).
 *
 * @param {string} action
 * @param {Record<string, unknown> | null} meta
 * @returns {number | null}
 */
function deltaUsdOf(action, meta) {
  if (!meta) return null;
  const raw =
    typeof meta.deltaUsd === 'number' && Number.isFinite(meta.deltaUsd) ? meta.deltaUsd :
    typeof meta.amountUsd === 'number' && Number.isFinite(meta.amountUsd) ? meta.amountUsd :
    typeof meta.grossAmountUsd === 'number' && Number.isFinite(meta.grossAmountUsd) ? meta.grossAmountUsd :
    null;
  if (raw == null) {
    if (
      typeof meta.amount === 'number' &&
      Number.isFinite(meta.amount) &&
      typeof meta.currency === 'string' &&
      meta.currency.toUpperCase() === 'USD'
    ) {
      return signApply(action, meta.amount);
    }
    return null;
  }
  return signApply(action, raw);
}

function signApply(action, n) {
  const outflow = /(REFUND|REVOKE|DELETE|SOFT_DELETE|EXPENSE)/i.test(action);
  const magnitude = Math.abs(n);
  return outflow ? -magnitude : magnitude;
}

/**
 * Extract a best-effort "Đối tượng" (target label) from meta. Tries several
 * common key patterns landed today (14/09):
 *
 *   `offerCode` · `projectCode` · `refCode` · `refLinkCode` · `linkCode`
 *   `profileCode` · `cid` · `campaignName` · `name` · `title`
 *
 * Falls back to `<target>#<targetId>` shape when meta yields nothing.
 * Returns null when neither is available (caller renders `—`).
 *
 * @param {Record<string, unknown> | null} meta
 * @param {string | null | undefined} target
 * @param {string | null | undefined} targetId
 * @returns {string | null}
 */
function targetOf(meta, target, targetId, action) {
  // Kỳ 3 (Master 5 phán 15/09 · Q-84-08 mask): password-reveal / password-set
  // rows NEVER expose target detail from meta — always mask. Reader UX shows
  // `••• (password action)` regardless of actor.
  if (action && (
    action.startsWith('ACCOUNT.PASSWORD_') ||
    action.startsWith('AFFILIATE_NETWORK_ACCOUNT.PASSWORD_')
  )) {
    // Prefer profileCode · networkKey composite when available (kỳ 3 writer
    // per RULES_COMMON §5 R-COMP-03 emits both in meta), else fall through to
    // masked target string.
    if (meta) {
      const p = meta.profileCode;
      const n = meta.networkKey;
      if (typeof p === 'string' && p.length && typeof n === 'string' && n.length) {
        return `${p} · ${n}`;
      }
      if (typeof p === 'string' && p.length) return p;
    }
    return '••• (password action)';
  }
  if (meta) {
    // Kỳ 3 composite target for PROFILE.NETWORK_ACCOUNT.* + ACCOUNT.* + PROFILE.PARTICIPATION.*:
    // `<profileCode> · <networkKey>` when both present (Master 5 phán 15/09).
    const pcode = meta.profileCode;
    const nkey = meta.networkKey;
    if (
      typeof pcode === 'string' && pcode.length &&
      typeof nkey === 'string' && nkey.length &&
      action && (
        action.startsWith('ACCOUNT.') ||
        action.startsWith('AFFILIATE_NETWORK_ACCOUNT.') ||
        action.startsWith('PROFILE.NETWORK_ACCOUNT.') ||
        action.startsWith('PROFILE.PARTICIPATION.')
      )
    ) {
      return `${pcode} · ${nkey}`;
    }
    for (const key of ['offerCode', 'projectCode', 'refCode', 'refLinkCode', 'linkCode', 'profileCode', 'campaignName', 'cid', 'name', 'title']) {
      const v = meta[key];
      if (typeof v === 'string' && v.length) return v;
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    }
  }
  if (target && targetId) return `${target}#${targetId}`;
  if (target) return String(target);
  return null;
}

/**
 * Extract a `{from, to}` change pair from meta. Looks for the following key
 * shapes (first match wins) — every writer today lands one of these:
 *
 *   { before: X, after: Y }
 *   { from: X, to: Y }
 *   { oldValue: X, newValue: Y }
 *   { assignedEmployeeIdFrom: X, assignedEmployeeIdTo: Y }
 *
 * Returns { from: null, to: displayable } when only "to" is present (an
 * assign/create where there was no prior state). Both null ⇒ null pair
 * (caller renders `—`).
 *
 * @param {Record<string, unknown> | null} meta
 * @returns {{ from: string | null, to: string | null } | null}
 */
function changeOf(meta) {
  if (!meta) return null;
  const pairs = [
    ['before', 'after'],
    ['from', 'to'],
    ['oldValue', 'newValue'],
    ['fromName', 'toName'],
  ];
  for (const [a, b] of pairs) {
    if (a in meta || b in meta) {
      const from = displayScalar(meta[a]);
      const to = displayScalar(meta[b]);
      if (from == null && to == null) continue;
      return { from, to };
    }
  }
  // assign_employee shape (targeted for OFFER.UPDATE writer today)
  if ('assignedEmployeeIdFrom' in meta || 'assignedEmployeeIdTo' in meta) {
    return {
      from: displayScalar(meta.assignedEmployeeIdFrom),
      to: displayScalar(meta.assignedEmployeeIdTo),
    };
  }
  return null;
}

/**
 * Classify a landed AuditLog row for the Offer History tab.
 *
 * Contract:
 *   - `row.action` is the raw action string from AuditLog.action (never null).
 *   - `row.metaJson` is the raw JSON string from AuditLog.metaJson (may be
 *     null · malformed · non-object).
 *   - `row.target` / `row.targetId` are the raw AuditLog cols (nullable).
 *
 * Returns a plain shape a React consumer can render directly:
 *
 *   trục         — key into TRUC_LABELS / TRUC_ICONS / TRUC_HUES; null ⇒ `—` chip.
 *   trucLabel    — Vietnamese label for the chip (null when trục is null).
 *   trucIcon     — Material Symbols slug for the chip icon (null when trục null).
 *   trucHue      — hue suffix for the chip's CSS class.
 *   target       — one-line "Đối tượng" or null (caller renders `—`).
 *   changeFrom   — "Thay đổi" left side (null ⇒ `—`).
 *   changeTo     — "Thay đổi" right side (null ⇒ `—`).
 *   deltaUsd     — money delta in USD (null ⇒ `—`; positive/negative signed).
 *
 * @param {{ action: string, metaJson?: string | null, target?: string | null, targetId?: string | null }} row
 * @returns {{
 *   trục: Truc,
 *   trucLabel: string | null,
 *   trucIcon: string | null,
 *   trucHue: string | null,
 *   target: string | null,
 *   changeFrom: string | null,
 *   changeTo: string | null,
 *   deltaUsd: number | null
 * }}
 */
export function classifyAuditRow(row) {
  const action = row?.action ?? '';
  const meta = parseMeta(row?.metaJson ?? null);
  const structured = readStructuredMeta(meta);
  const trục = trucOfAction(action);
  const target = targetOf(meta, row?.target ?? null, row?.targetId ?? null, action);
  const passwordMasked = isPasswordMaskedAction(action);
  // Password-mask short-circuit for change pair: never surface before/after
  // for password-* rows even if a regression writer lands raw values in meta.
  // Dual-accept: prefer structured meta delta (first entry) when present;
  // legacy rows fall back to the freeform changeOf() heuristic.
  let change = null;
  if (!passwordMasked) {
    if (structured && structured.delta.length > 0) {
      const first = structured.delta[0];
      change = {
        from: first.before == null ? null : displayScalar(first.before),
        to: first.after == null ? null : displayScalar(first.after),
      };
    } else {
      change = changeOf(meta);
    }
  }
  const deltaUsd = deltaUsdOf(action, meta);
  return {
    trục,
    trucLabel: trục ? TRUC_LABELS[trục] : null,
    trucIcon: trục ? TRUC_ICONS[trục] : null,
    trucHue: trục ? TRUC_HUES[trục] : null,
    target,
    changeFrom: change?.from ?? null,
    changeTo: change?.to ?? null,
    deltaUsd,
    passwordMasked,
    // K-MONEY-GRAIN · kỳ 4 · α · structured shape for downstream renderers.
    // Null for legacy rows · consumers may fall back to changeFrom/changeTo.
    structuredKind: structured?.kind ?? null,
    structuredDelta: structured?.delta ?? [],
    structuredBefore: structured?.before ?? null,
    structuredAfter: structured?.after ?? null,
  };
}
