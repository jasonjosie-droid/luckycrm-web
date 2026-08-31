// SHARED · assertExemptions — runner for guard-file EXEMPTIONS arrays.
// SOURCE: D329 (2026-08-31) · UI_LAW §6 NỢ-02 · origin case K-UX-DECRUFT §DEBT-1
// (G-05 chừa họ `<span>W<n></span>` với lý do "đợi /campaigns/overview redirect"
// — route đó đã bị xoá TRƯỚC khi khối viết; guard xanh, và xanh đúng, vì danh
// sách miễn trừ là phần duy nhất của một guard mà chính nó không bao giờ kiểm được).
//
// Contract: every guard that carries an exemption declares it as
//   { id: string, condition: string, verify: () => boolean }
// and calls assertExemptions(list, { label }) exactly once. The runner throws on
// the first `verify()` returning false, naming `id` and `condition` in the error
// so RED tells you WHICH premise died.
//
// 🟥 PRINCIPLE — write this into every EXEMPTIONS entry:
//   A `verify` that greps the live tree can go green for the wrong reason when
//   the thing it looks for is deleted. Where an exemption IS about repo state
//   ("this route still exists"), the verify MUST assert the state it CLAIMS,
//   so its disappearance turns the assertion RED. Prefer inline fixtures over
//   grep-of-tree; where a tree grep is unavoidable, its meaning must be "the
//   state I depend on exists", not "the state I depend on can be found".
//
// Guards keep their OWN entries local (they are guard-specific facts); only the
// checker travels via this module. That split is what stops this from becoming
// a second-copy problem in the other direction — one centralised list of
// everyone's exemptions would be worse than none.

/**
 * @typedef {Object} Exemption
 * @property {string} id         short-slug identifier
 * @property {string} condition  one-sentence rationale
 * @property {() => boolean} verify  runnable check; MUST return true when the exemption still holds
 */

/**
 * @param {ReadonlyArray<Exemption>} list
 * @param {{ label: string }} opts   `label` prefixes every failure message
 * @throws {Error} on the first failing verify, on a missing/non-function verify, or on a malformed entry
 * @returns {number} count of entries checked (all passed)
 */
export function assertExemptions(list, opts) {
  const label = String(opts && opts.label || 'guard');
  if (!Array.isArray(list)) {
    throw new Error(`[${label} EXEMPTIONS] not an array (got ${typeof list}) — see D329`);
  }
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e || typeof e !== 'object') {
      throw new Error(`[${label} EXEMPTIONS] entry #${i} is not an object — see D329`);
    }
    const id = typeof e.id === 'string' && e.id.length > 0 ? e.id : `#${i}`;
    const condition = typeof e.condition === 'string' && e.condition.length > 0
      ? e.condition
      : '(no condition text)';
    if (typeof e.verify !== 'function') {
      // 🟥 NỢ-02: an entry without a runnable check is the prose deferral D329 exists to forbid.
      throw new Error(
        `[${label} EXEMPTIONS] entry "${id}" has no runnable verify() — that is the `
        + `prose deferral D329 exists to forbid. Add a verify: () => boolean that asserts `
        + `the state the exemption claims. Condition on record: ${condition}`,
      );
    }
    let ok;
    try {
      ok = e.verify();
    } catch (err) {
      throw new Error(
        `[${label} EXEMPTIONS] entry "${id}" · verify() threw: ${err && err.message ? err.message : err}. `
        + `Condition on record: ${condition}`,
      );
    }
    if (ok !== true) {
      throw new Error(
        `[${label} EXEMPTIONS] entry "${id}" · verify() returned ${JSON.stringify(ok)} (expected true). `
        + `Condition on record: ${condition}. `
        + `Read: either the exemption is WRONG, or its condition has been COLLECTED — pick one.`,
      );
    }
  }
  return list.length;
}
