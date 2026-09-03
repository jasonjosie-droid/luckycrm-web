// SHARED · baseline ratchet · K-DS-GUARD block · SOURCE: kt-ui-law pattern factored out
//
// Ratchet mechanism ARCHITECTURE_CONTRACT §3.3:
//   - guard scans the tree and produces `hits` (Set<"file:line">)  — BARE keys, no content
//   - baseline file stores each entry as `<file>:<line> · <trimmed-content>` for human read
//   - RED when hits ⊄ baseline (a NEW violation appeared)
//   - GREEN when hits ⊆ baseline (nothing new)
//   - baseline auto-shrinks safely via WARN when a hit disappears (DS-4 fixed something)
//
// Comparison is on `file:line` only. Content is captured at write time from live source
// so the on-disk baseline is readable but the compare is drift-tolerant to line-shifts
// within the same file (a line moving from 40 to 44 shows up as new-entry-with-known-
// content, which the pairing check resolves against removed entries).
//
// SOURCE: pattern lifted from kt-ui-law.test.mjs loadBaseline/writeBaseline/ratchet.
// That inline copy predates this shared helper; kt-ui-law SHOULD be refactored to use
// this module in a follow-up (see ship report §NÂNG-LUẬT). NOT touched now — sister block.
//
// L-02 note: this is the CANONICAL shared implementation. Do NOT copy this pattern
// into a new kt-ds-* file — import from here.
//
// Env vars:
//   UPDATE_KT_DS_BASELINES=1   regenerate baseline file (records current hits with content
//                              re-read from source · use only after Jason/MASTER confirm)
//   KT_DS_BASELINE_ALLOW_NEW=1 when regenerating, allow entries that do not content-pair
//                              with a removed baseline row (K-CR-TRUTH Vế 3 sister-rule)

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/**
 * Parse a baseline file into a Map<file:line, content|null>.
 * Row format: `<file>:<line> · <trimmed-content>` (new) or bare `<file>:<line>` (legacy).
 * Blank lines and lines starting with `#` are skipped.
 */
export function loadBaselineWithContent(path) {
  const m = new Map();
  if (!existsSync(path)) return m;
  const src = readFileSync(path, 'utf8');
  for (const raw of src.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf(' · ');
    if (idx > 0) {
      m.set(line.slice(0, idx), line.slice(idx + 3));
    } else {
      m.set(line, null);
    }
  }
  return m;
}

/** Set of `file:line` keys only (drops content pairing — used for hits ⊆ baseline compare). */
export function loadBaseline(path) {
  return new Set(loadBaselineWithContent(path).keys());
}

/**
 * hits: Set<file:line>. baseline: Set<file:line>. Returns { newHits, fixed }.
 */
export function ratchet(hits, baseline) {
  const newHits = [];
  for (const h of hits) if (!baseline.has(h)) newHits.push(h);
  const fixed = [];
  for (const b of baseline) if (!hits.has(b)) fixed.push(b);
  return { newHits, fixed };
}

/**
 * Read the content of an entry `file:line` for baseline pairing. Default resolver
 * reads relative to `rootDir`. Returns the trimmed line content, or empty string.
 */
export function readEntryContent(entry, rootDir) {
  const idx = entry.lastIndexOf(':');
  if (idx < 0) return '';
  const rel = entry.slice(0, idx);
  const lineNo = Number(entry.slice(idx + 1));
  if (!Number.isFinite(lineNo)) return '';
  const abs = resolve(rootDir, rel);
  if (!existsSync(abs)) return '';
  try {
    const src = readFileSync(abs, 'utf8');
    const lines = src.split('\n');
    return (lines[lineNo - 1] || '').trim().slice(0, 200);
  } catch { return ''; }
}

/**
 * Regenerate baseline file. `hits` bare Set<file:line>. Content is re-read from source
 * at write time. Refuses to add new-content entries that do not pair with a removed
 * baseline entry (by content) unless KT_DS_BASELINE_ALLOW_NEW=1.
 *
 * @param {string} path                       absolute path to baseline file
 * @param {Set<string>} hits                  bare `file:line` set
 * @param {string} comment                    one-line reason (goes into header)
 * @param {{ rootDir: string, getContent?: (entry: string) => string }} opts
 */
export function writeBaseline(path, hits, comment, opts) {
  const rootDir = opts && opts.rootDir;
  if (!rootDir) throw new Error('writeBaseline requires opts.rootDir for content resolution');
  const getContent = (opts && opts.getContent) || ((entry) => readEntryContent(entry, rootDir));
  const sorted = [...hits].sort();
  const currentContentByEntry = new Map();
  for (const e of sorted) currentContentByEntry.set(e, getContent(e));

  const prev = loadBaselineWithContent(path);
  const isBootstrap = prev.size === 0;
  if (!isBootstrap) {
    // K-DS-GUARD LÔ 0 · 0.d correction (MASTER B+ addendum):
    // The pool must be a MULTISET (Map<content, count>) built from REMOVED entries only
    // (prev entries not present in current hits). Each paired new entry CONSUMES one
    // count. This closes the "N identical-content new entries pair against ONE removed"
    // hole — exactly the shape G-25b (dup-selector) exists to catch.
    // Correction also: an entry whose resolved content is empty/null is treated as
    // UNPAIRED (refuse unless KT_DS_BASELINE_ALLOW_NEW=1), not silently skipped.
    //
    // FIX-1 · MASTER phán ca 10 · STOP #6 (rebase onto fca0e0c · g23 case):
    // On exact `file:line` key match, ALSO compare normalized content. When
    // current content differs from previous content at the same key, the OLD
    // content is treated as REMOVED (goes into the pool) and the current hit
    // is treated as a NEW candidate that must content-pair like any other.
    // Without this, a NEW violation landing on the line of an old, moved one
    // silently passes as "drift-zero" — the exact ratchet hole that let
    // g23's 16px→872 shift refuse without cause during the fca0e0c rebase.
    const normContent = (c) => (c == null ? null : String(c).trim());
    const prevRemovedByFile = new Map(); // rel -> Map<content, count>
    for (const [entry, content] of prev.entries()) {
      if (content == null) continue;
      if (hits.has(entry)) {
        // Same key present in both. Compare content — same-key + same-content
        // is a true drift-zero pair (skip pool). Same-key + different content
        // means the OLD content moved elsewhere or was replaced; pool the OLD
        // content as removed so it can pair against wherever it now appears.
        const curr = normContent(currentContentByEntry.get(entry));
        const prevC = normContent(content);
        if (curr === prevC) continue; // drift-zero pair · no pool
        // fall through: pool OLD content as removed
      }
      const [rel] = entry.split(':');
      if (!prevRemovedByFile.has(rel)) prevRemovedByFile.set(rel, new Map());
      const pool = prevRemovedByFile.get(rel);
      pool.set(content, (pool.get(content) || 0) + 1);
    }
    const unpaired = [];
    for (const e of sorted) {
      if (prev.has(e)) {
        // Same-key entry. Compare content — drift-zero pair skips pool. If
        // content differs, current hit is a NEW candidate that needs pairing.
        const curr = normContent(currentContentByEntry.get(e));
        const prevC = normContent(prev.get(e));
        if (curr === prevC) continue; // drift-zero
        // fall through: current hit needs content-pairing like any other new
      }
      const content = currentContentByEntry.get(e);
      if (!content) {
        unpaired.push(`${e} · <empty content, cannot pair>`);
        continue;
      }
      const [rel] = e.split(':');
      const pool = prevRemovedByFile.get(rel);
      const remaining = pool ? (pool.get(content) || 0) : 0;
      if (remaining <= 0) {
        unpaired.push(`${e} · ${content.slice(0, 100)}`);
        continue;
      }
      pool.set(content, remaining - 1); // CONSUME one count
    }
    if (unpaired.length > 0 && process.env.KT_DS_BASELINE_ALLOW_NEW !== '1') {
      throw new Error(
        `writeBaseline refuse: ${unpaired.length} unpaired new entry(s) not content-matched. `
        + `Set KT_DS_BASELINE_ALLOW_NEW=1 after verifying each is a real addition.\n  `
        + unpaired.slice(0, 10).join('\n  ')
        + (unpaired.length > 10 ? `\n  … and ${unpaired.length - 10} more` : ''),
      );
    }
  }

  const flagNote = process.env.KT_DS_BASELINE_ALLOW_NEW === '1' ? ' · KT_DS_BASELINE_ALLOW_NEW=1' : '';
  const header = `# baseline for ${comment.split('·')[0].trim()}\n`
    + `# generated by tests/_lib/ratchet.mjs · UPDATE_KT_DS_BASELINES=1${flagNote} · ${new Date().toISOString()}\n`
    + `# ${comment}\n`
    + `# format: <file>:<line> · <trimmed-source-content> (K-CR-TRUTH Vế 3 · content-pairing)\n\n`;
  const rows = sorted.map((e) => {
    const c = currentContentByEntry.get(e);
    return c ? `${e} · ${c}` : e;
  });
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(path, header + rows.join('\n') + '\n');
  return sorted.length;
}
