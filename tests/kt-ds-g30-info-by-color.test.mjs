#!/usr/bin/env node
// kt-ds-g30-info-by-color · K-DS-GUARD (NGƯỠNG) · G-30 · DR-19
//
// SOURCE: §DS-3 BỔ SUNG G-30 · DR-19 (WCAG 1.4.1 · info not conveyed by colour alone) ·
//        D330 (recompute contrast · both directions · LAW UI_LAW §6 NỢ-03) · D331
//        (focal step chip uses -text not -stroke · LAW UI_LAW S-15) · K-DS_EXECUTOR
//        "Phán ca 10 · L3 group new-guard sequence" · new-guard #3 of 4.
//
// LUẬT (G-30 · DR-19 · WCAG 1.4.1): a state marker (chip / dot / pill) that carries a
// COLOUR class as its only differentiator between states is inaccessible — screen-reader
// users, colour-blind users, and low-contrast contexts (bright sunlight, dying displays)
// all lose the signal. The DS way is: colour + text label OR colour + icon OR colour +
// aria-label / title / role="status".
//
// Detection (STARTER shape · MASTER rules on widening based on dry-run data):
//   RED clause 1 (self-closing colour-only marker) · a self-closing JSX element
//     (`<span … />`, `<div … />`, `<i … />`) whose className contains a colour-encoding
//     class AND lacks any accessibility hook (`aria-label` · `aria-labelledby` · `title` ·
//     `role="status"` · `role="alert"` · `sr-only` sibling class).
//
// Colour classes covered (Tailwind chromatic + neutral + LKCRM semantic + LP category families):
//   bg-{red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose}[-N]
//   bg-{gray|neutral|zinc|slate|stone}[-N]   (neutral-family widen · MASTER ca 11 ruling)
//   bg-{good|bad|warn|danger|success|info}(-N)?
//   bg-badge-{good|bad|warn|...}   (LKCRM semantic-token widen · MASTER ca 11 ruling)
//   bg-state-{good|bad|warn|neutral} · bg-status-{...}
//   bg-cat-{cyan|orange|violet|green|rose}(-{solid|contrast|fg|subtle|muted|emphasized|border|focus})?
//
// Ⓜ RED→GREEN (pure fn · fixture-driven · no src/ mutation):
//   RED (bare dot)     · `<span className="w-2 h-2 rounded-full bg-red-500" />`     → 1 hit
//   RED (color-cat)    · `<span className="bg-cat-orange-solid rounded" />`         → 1 hit
//   GREEN (aria-label) · `<span className="w-2 h-2 rounded-full bg-red-500" aria-label="Error" />`  → 0 hits
//   GREEN (title)      · `<span className="bg-red-500" title="Danger" />`           → 0 hits
//   GREEN (role)       · `<span className="bg-red-500" role="status" />`            → 0 hits
//   GREEN (sr-only)    · `<span className="bg-red-500 sr-only"></span>`             → 0 hits (visually-hidden text still declares state)
//   GREEN (with text)  · `<span className="bg-red-500">Error</span>`                → 0 hits (not self-closing · has text child)
//   GREEN (no color)   · `<span className="w-2 h-2 rounded-full" />`                → 0 hits (no colour class)
//   GREEN (fg only)    · `<span className="text-fg-muted" />`                       → 0 hits (fg-* semantic tokens accepted · not a state-colour)
//
// Bootstrap baseline: whatever colour-only markers sit in the tree today. That set IS the
// DR-19 red map for DS-4's accessibility sweep · fix per site adds aria-label / title /
// role / sr-only text, or replaces with a labelled component (.lp-chip with a text child).

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g30-info-by-color.txt');
const TAG = '[kt-ds-g30-info-by-color · G-30 · DR-19 · WCAG 1.4.1]';

// Colour-encoding class token regex. Matches Tailwind palette names, LKCRM semantic
// state names, and LP category-family names — the moment a self-closing marker paints
// itself with one of these AND has no accessibility hook, information is being
// conveyed by colour alone.
const RX_COLOR_CLASS = /\b(?:bg|text)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|gray|neutral|zinc|slate|stone|good|bad|warn|danger|success|info|badge-\w+|state-\w+|status-\w+|cat-(?:cyan|orange|violet|green|rose)(?:-\w+)?)\b/;

// Self-closing JSX element opening: match `<Tag ... />` where Tag ∈ {span,div,i}.
// Matches attributes greedily until the `/>` and captures the attribute soup for
// downstream accessibility-hook inspection.
const RX_SELF_CLOSING = /<(span|div|i)\b([^>]*?)\/>/g;

// Accessibility hook detectors — presence of ANY of these on the tag means the
// state is conveyed via a channel other than colour (or explicitly delegated to
// another channel via aria-hidden per MASTER ca 11 ruling: aria-hidden declares
// the element as DECORATIVE and removes it from the a11y tree; whether the
// "somewhere else" signal actually exists is a separate defect class outside
// G-30's observable scope).
function hasAccessibilityHook(attrSoup) {
  return /\baria-label\s*=/.test(attrSoup)
    || /\baria-labelledby\s*=/.test(attrSoup)
    || /\baria-describedby\s*=/.test(attrSoup)
    || /\baria-hidden\b/.test(attrSoup)           // decorative delegation · MASTER ca 11
    || /\btitle\s*=/.test(attrSoup)
    || /\brole\s*=\s*['"`](?:status|alert|img|separator)['"`]/.test(attrSoup)
    || /\bclassName\s*=\s*[^>]*\bsr-only\b/.test(attrSoup); // visually-hidden label
}

function walkTsx(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkTsx(p, out);
    else if (['.tsx', '.ts'].includes(extname(name).toLowerCase())) out.push(p);
  }
}

// Pure fn: given JSX text (comment-stripped by caller for real files), return
//   Array<{ line, tag, sample, colorSample }>
// for every self-closing colour-only marker.
export function scanForInfoByColorOnly(text) {
  const lines = text.split('\n');
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    RX_SELF_CLOSING.lastIndex = 0;
    let m;
    while ((m = RX_SELF_CLOSING.exec(ln)) !== null) {
      const tag = m[1];
      const attrSoup = m[2] || '';
      const colorMatch = attrSoup.match(RX_COLOR_CLASS);
      if (!colorMatch) continue;
      if (hasAccessibilityHook(attrSoup)) continue;
      hits.push({
        line: i + 1,
        tag,
        sample: `<${tag} …/>`,
        colorSample: colorMatch[0],
      });
    }
  }
  return hits;
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}

const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsMain) {
  const files = [];
  for (const r of [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')]) {
    try { if (statSync(r).isDirectory()) walkTsx(r, files); } catch {}
  }
  const hits = new Set();
  const detailsByLoc = new Map();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const found = scanForInfoByColorOnly(scanned);
    if (found.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    for (const h of found) {
      const loc = `${rel}:${h.line}`;
      hits.add(loc);
      if (!detailsByLoc.has(loc)) detailsByLoc.set(loc, []);
      detailsByLoc.get(loc).push(h);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-30 · pre-existing colour-only markers (self-closing without aria/title/role/sr-only) · bootstrap = DR-19 red map · DS-4 accessibility sweep target', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new colour-only marker(s):`);
    for (const h of newHits) {
      const details = detailsByLoc.get(h) || [];
      const summary = details.map((d) => `${d.tag}[${d.colorSample}]`).join(', ');
      console.error(`  · ${h}  [${summary}]`);
    }
    console.error(`
${TAG} DR-19 · WCAG 1.4.1: info cannot be conveyed by colour alone. Add one of:
  aria-label="<state>"    (screen-reader announces state)
  title="<state>"         (native tooltip carries state)
  role="status"           (assistive-tech treats as live status)
  <span className="sr-only">…</span> sibling (visually-hidden label)
Or replace the self-closing marker with a labelled component (e.g., <div className="lp-chip">…text…</div>).
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new · ${baseline.size} baseline`);
  process.exit(0);
}
