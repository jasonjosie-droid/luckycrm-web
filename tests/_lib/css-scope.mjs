// SHARED · CSS brace-depth scope parser · K-DS-GUARD block.
//
// SOURCE: kt-ds-g25b-dup-selector.test.mjs (0.b brace-loop fix at 926627b · MASTER B+
// addendum · G-25b false-positive fix). Lifted to a shared module per MASTER phán
// ca 9 · 03/09 (vòng 3 g25b verified exemption): the reconciler needs the same
// scope logic the guard uses to verify each 2e-dup-selector extra row as either
// "cross-scope A-semantic dup (EXEMPT)" or "same-scope intra dup (real gap)".
// L-02: this is the CANONICAL scope parser · the guard imports it, the reconciler
// imports it. Do NOT copy the brace-loop logic anywhere else.
//
// Zero side effects: no top-level file I/O, no console, no process.exit.

import { stripComments } from './strip-comments.mjs';

/**
 * Scan CSS text and record every non-@ selector along with its nearest at-rule
 * ancestor scope. Uses brace-depth tracking: each `{` pushes a frame (either
 * `{kind:'at', label:<selector>}` for @-rules or `{kind:'plain', label:...}`
 * for regular rules); each `}` pops one frame; a selector's scope is the
 * nearest `at` frame in the stack, or `'top'` if none.
 *
 * @param {string} cssText   raw CSS source (comments stripped internally)
 * @returns {Array<{line:number, selector:string, scope:string}>}
 */
export function scanCssSelectorScopes(cssText) {
  const scanned = stripComments(cssText);
  const lines = scanned.split('\n');
  const frames = [];
  const nearestAtScope = () => {
    for (let k = frames.length - 1; k >= 0; k--) {
      if (frames[k].kind === 'at') return frames[k].label;
    }
    return 'top';
  };
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let j = 0;
    while (j < line.length) {
      const openIdx = line.indexOf('{', j);
      const closeIdx = line.indexOf('}', j);
      let next = -1; let ch;
      if (openIdx >= 0 && (closeIdx < 0 || openIdx < closeIdx)) { next = openIdx; ch = '{'; }
      else if (closeIdx >= 0) { next = closeIdx; ch = '}'; }
      else break;
      if (ch === '{') {
        const selector = line.slice(j, next).trim().replace(/\s+/g, ' ');
        if (selector.startsWith('@')) {
          frames.push({ kind: 'at', label: selector });
        } else {
          frames.push({ kind: 'plain', label: selector });
          if (selector.length > 0) {
            out.push({ line: i + 1, selector, scope: nearestAtScope() });
          }
        }
      } else {
        if (frames.length > 0) frames.pop();
      }
      j = next + 1;
    }
  }
  return out;
}

/**
 * Group scanned selector records by `${scope}::${selector}` → line-number list.
 * Convenience wrapper for the guard: any key whose list has length > 1 is an
 * A-semantic intra-scope duplicate; lines[1..] are the hit lines.
 *
 * @param {Array<{line:number, selector:string, scope:string}>} records
 * @returns {Map<string, Array<number>>}
 */
export function groupDupSelectors(records) {
  const map = new Map();
  for (const r of records) {
    const key = `${r.scope}::${r.selector}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r.line);
  }
  return map;
}

/**
 * Verify a single survey extra row of cat 2e-dup-selector against A semantic.
 * Survey `current` field encodes the pattern `<selector> ×<n> lines <l1>,<l2>[,...]`.
 * Parse it, compute the scope of each listed line via scanCssSelectorScopes,
 * and return exempt=true iff the same selector's occurrences sit in ≥2 DIFFERENT
 * at-rule scopes (Ⓜ-D2 A semantic: cross-media dup is legitimate).
 *
 * @param {{file:string, line:number, current:string}} row
 * @param {string} cssText   raw CSS source of `row.file`
 * @returns {{exempt:boolean, reason:string, scopes:Array<string>}}
 */
export function verify2eDupExempt(row, cssText) {
  const m = row.current.match(/^(.+?)\s*×\d+\s+lines\s+([\d,\s]+)$/);
  if (!m) {
    return { exempt: false, reason: 'unparsable survey current (expected "<selector> ×N lines A,B,...")', scopes: [] };
  }
  const selector = m[1].trim();
  const lineList = m[2].split(',').map((s) => Number(s.trim())).filter(Number.isFinite);
  if (lineList.length < 2) {
    return { exempt: false, reason: 'survey lists <2 occurrences (not a dup by any semantic)', scopes: [] };
  }
  const records = scanCssSelectorScopes(cssText);
  // Index records by (line, selector) for quick lookup.
  const byLine = new Map();
  for (const r of records) {
    // A single line can host multiple selectors if the writer packed them; keep first-match.
    const key = `${r.line}::${r.selector}`;
    if (!byLine.has(key)) byLine.set(key, r);
  }
  const scopes = new Set();
  for (const ln of lineList) {
    const rec = byLine.get(`${ln}::${selector}`);
    if (rec) scopes.add(rec.scope);
    else scopes.add(`unresolved@${ln}`);
  }
  if (scopes.size >= 2) {
    return { exempt: true, reason: 'Ⓜ-D2 A semantic · cross-scope dup (legitimate responsive)', scopes: [...scopes] };
  }
  return { exempt: false, reason: 'same-scope · guard should catch (potential guard THIẾU)', scopes: [...scopes] };
}
