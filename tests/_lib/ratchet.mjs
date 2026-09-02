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
    // Pool of previously-baselined contents per file (only entries with known content).
    const prevContentByFile = new Map();
    for (const [entry, content] of prev.entries()) {
      if (content == null) continue;
      const [rel] = entry.split(':');
      if (!prevContentByFile.has(rel)) prevContentByFile.set(rel, new Set());
      prevContentByFile.get(rel).add(content);
    }
    const unpaired = [];
    for (const e of sorted) {
      if (prev.has(e)) continue; // exact same file:line = drift-zero pair
      const content = currentContentByEntry.get(e);
      if (!content) continue;
      const [rel] = e.split(':');
      const pool = prevContentByFile.get(rel);
      if (!pool || !pool.has(content)) unpaired.push(`${e} · ${content.slice(0, 100)}`);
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
