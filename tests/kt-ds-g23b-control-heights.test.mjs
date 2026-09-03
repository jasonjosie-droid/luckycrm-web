#!/usr/bin/env node
// kt-ds-g23b-control-heights · K-DS-GUARD (NGƯỠNG) · G-23b
//
// SOURCE: §DS-3 BỔ SUNG G-23 (chiều cao điều khiển) · K-DS_EXECUTOR "Phán ca 10 ·
//        báo cáo #5" (approved shape · tag-aware · scale = --ctl-{xs,sm,md,lg} ∪
//        --sel-{sm,md}) · L3 group new-guard sequence · guard #5 of 6 remaining
//        (G-24 · G-29 · G-30 · G-31 landed; G-23b + G-19c close the chain).
//
// LUẬT (G-23b): form-control height must resolve to a token on the --ctl-* /
// --sel-* scale · buttons / inputs / selects / textareas / .lp-btn / .lp-input /
// .lp-select / .lp-field / .lp-chip use --ctl-{xs,sm,md,lg} (24/28/32/40px);
// checkboxes and chips use --sel-{sm,md} (16/20px). Raw height literals (px,
// non-bridged Tailwind `h-N` default classes, arbitrary `h-[Npx]`) diverge
// the control anatomy from the token scale and re-create the "43 button
// variants" pathology on the height axis instead of the palette axis.
//
// Two scanners, one guard, one baseline:
//   Scanner A (CSS) · walk .css under src/, parse rules, RED when
//     rule's selector targets a CONTROL_SELECTOR AND rule declares
//     `height`/`min-height` with a numeric literal (px, unitless) whose
//     value is NOT in the on-scale set {16, 20, 24, 28, 32, 40}. Declarations
//     using `var(--ctl-*)` / `var(--sel-*)` / `auto` / `inherit` / `unset`
//     are ON-scale by construction.
//   Scanner B (JSX) · walk .tsx/.ts, RED when a lowercase-tag JSX element
//     from CONTROL_TAGS carries `h-[Npx]` (arbitrary) OR `h-N` (Tailwind
//     default 4px-per-step, so h-N ⇒ 4N px) OR `style={{ height: N }}` with
//     N not in the on-scale set. Bridged classes `h-ctl-*` and `h-sel-*`
//     are ON-scale (matching tailwind.config.ts extend.height bridge).
//
// Ⓜ RED→GREEN (pure fn · fixture-driven · no src/ mutation):
//   CSS RED   · `.lp-btn { height: 40px }`                                      → 1 hit (40 in scale ⇒ WAIT 40 IS in scale · use 41 for RED · e.g., `.lp-btn { height: 41px }`)
//   CSS RED   · `.lp-btn { height: 41px }`                                      → 1 hit (41 not in {16,20,24,28,32,40})
//   CSS GREEN · `.lp-btn { height: var(--ctl-lg) }`                             → 0 hits (token · always ON scale)
//   CSS GREEN · `.lp-btn { height: 40px }`                                      → 0 hits (40 in scale · numeric literal on scale accepted)
//   JSX RED   · `<button className="h-[41px]">S</button>`                       → 1 hit (arbitrary 41 not in scale)
//   JSX RED   · `<button className="h-11">S</button>`                           → 1 hit (h-11 = 44px, not in scale)
//   JSX GREEN · `<button className="h-ctl-lg">S</button>`                       → 0 hits (bridged class · ON scale)
//   JSX GREEN · `<button className="h-10">S</button>`                           → 0 hits (h-10 = 40px, IN scale)
//   JSX GREEN · `<Button size="lg">S</Button>`                                  → 0 hits (uppercase component ref · anatomy owned by component)
//   JSX GREEN · `<div className="h-[41px]">…</div>`                             → 0 hits (div not a control tag)
//
// Bootstrap baseline: whatever off-scale control heights sit in the tree today.
// That set IS the DR-partial red map for DS-4 sweep (matches G-23 residual for
// heights).

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const GLOBALS = join(SRC, 'app', 'globals.css');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g23b-control-heights.txt');
const TAG = '[kt-ds-g23b-control-heights · G-23b]';

// Read the on-scale set from globals.css --ctl-* and --sel-* declarations.
// Each token is calc(var(--size-unit) * N) — resolve N to px by reading
// --size-unit (4px by convention). If globals.css is malformed, fall back
// to the K-DS_PLAN §2 canon: {16, 20, 24, 28, 32, 40}.
function loadHeightScale() {
  const fallback = new Set([16, 20, 24, 28, 32, 40]);
  let raw;
  try { raw = readFileSync(GLOBALS, 'utf8'); } catch { return fallback; }
  const scanned = stripComments(raw);
  // --size-unit: <N>px;
  const mUnit = scanned.match(/--size-unit\s*:\s*(\d+(?:\.\d+)?)px\b/);
  const sizeUnit = mUnit ? Number(mUnit[1]) : 4;
  const scale = new Set();
  // --ctl-{xs|sm|md|lg}: calc(var(--size-unit) * <N>) ;
  const rxCtl = /--(?:ctl|sel)-[a-z]+\s*:\s*calc\(\s*var\(--size-unit\)\s*\*\s*(\d+(?:\.\d+)?)\s*\)/g;
  let m;
  while ((m = rxCtl.exec(scanned)) !== null) {
    scale.add(Number(m[1]) * sizeUnit);
  }
  // Also accept direct px declarations if present.
  const rxCtlPx = /--(?:ctl|sel)-[a-z]+\s*:\s*(\d+(?:\.\d+)?)px\b/g;
  while ((m = rxCtlPx.exec(scanned)) !== null) {
    scale.add(Number(m[1]));
  }
  return scale.size > 0 ? scale : fallback;
}

// Selectors that identify a form control (both element tags and .lp-* classes).
const CONTROL_SELECTOR_TOKENS = [
  'button', 'input', 'select', 'textarea',
  '.lp-btn', '.lp-input', '.lp-select', '.lp-field', '.lp-chip',
];

// JSX tags that identify a form control (native lowercase only · uppercase
// components own their own anatomy).
const CONTROL_TAGS = new Set(['button', 'input', 'select', 'textarea']);

// Test a CSS selector for control targeting. A selector matches if ANY of its
// tokens (comma-separated) references a control tag or .lp-* class from the
// CONTROL_SELECTOR_TOKENS list. Uses word-boundary matching so `.lp-btn`
// doesn't match `.lp-btn-toolbar`.
function selectorTargetsControl(selector) {
  for (const token of CONTROL_SELECTOR_TOKENS) {
    // Element tags: word boundary; classes: literal-with-boundary.
    if (token.startsWith('.')) {
      const rx = new RegExp(`\\${token}(?![-\\w])`);
      if (rx.test(selector)) return true;
    } else {
      const rx = new RegExp(`(^|[\\s,>+~])${token}(?![-\\w])`, 'i');
      if (rx.test(selector)) return true;
    }
  }
  return false;
}

function walkFiles(dir, out, exts) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkFiles(p, out, exts);
    else if (exts.has(extname(name).toLowerCase())) out.push(p);
  }
}

// Scanner A · CSS · find rules targeting control selectors + off-scale height literals.
export function scanCssControlHeights(cssText, scale) {
  const hits = [];
  const text = cssText;
  const ruleRx = /([^{}]+)\{([^{}]*)\}/g;
  let rm;
  while ((rm = ruleRx.exec(text)) !== null) {
    const selector = rm[1].trim();
    const body = rm[2];
    if (!selector || !body) continue;
    if (!selectorTargetsControl(selector)) continue;
    // Compute line number of the rule opening (position of the `{`).
    const braceAbs = rm.index + rm[1].length;
    const line = text.slice(0, braceAbs).split('\n').length;
    // Extract height / min-height declarations.
    const declRx = /\b(min-height|height)\s*:\s*([^;]+?)\s*(?:;|$)/g;
    let dm;
    while ((dm = declRx.exec(body)) !== null) {
      const prop = dm[1];
      const value = dm[2].trim();
      // Accept var(), auto/inherit/unset, keep declarations that read tokens.
      if (/^var\s*\(/i.test(value)) continue;
      if (/^(auto|inherit|initial|unset|revert|none)$/i.test(value)) continue;
      if (/^100%$|^\d+(?:\.\d+)?vh\b/i.test(value)) continue; // full-height / viewport
      // Numeric literal (px OR unitless zero).
      const mNum = value.match(/^(\d+(?:\.\d+)?)(px)?$/);
      if (!mNum) {
        hits.push({ line, selector, prop, value, kind: 'non-numeric-literal' });
        continue;
      }
      const n = Number(mNum[1]);
      if (n === 0) continue; // 0 always ON scale (reset)
      if (!scale.has(n)) {
        hits.push({ line, selector, prop, value, kind: 'off-scale-css' });
      }
    }
  }
  return hits;
}

// Scanner B · JSX · find control tags with off-scale h-N / h-[Npx] / inline height.
// Tailwind default height scale · 1 unit = 4px. h-N ⇒ 4*N px. h-[Npx] is arbitrary.
// Bridged classes h-ctl-* and h-sel-* are ON scale by construction.
export function scanJsxControlHeights(text, scale) {
  const hits = [];
  const lines = text.split('\n');
  // Regex captures a lowercase-tag JSX element opening + attribute soup up to
  // either `>` or `/>`.
  const openTagRx = /<([a-z][a-z0-9]*)\b([^<>]*?)\/?>/g;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    openTagRx.lastIndex = 0;
    let m;
    while ((m = openTagRx.exec(ln)) !== null) {
      const tag = m[1];
      if (!CONTROL_TAGS.has(tag)) continue;
      const attrSoup = m[2] || '';
      // Extract className string/template value.
      const clsMatch = attrSoup.match(/className\s*=\s*(?:{`([^`]*)`}|['"]([^'"]*)['"])/);
      const cls = clsMatch ? ((clsMatch[1] ?? clsMatch[2]) || '') : '';
      if (cls) {
        const clsPlain = cls.replace(/\$\{[^}]*\}/g, ' ');
        const tokens = clsPlain.split(/\s+/).filter(Boolean);
        for (const t of tokens) {
          // Bridged: h-ctl-* / h-sel-* are ON scale.
          if (/^h-(ctl|sel)-[a-z]+$/.test(t)) continue;
          // Arbitrary: h-[Npx].
          const mArb = t.match(/^h-\[(\d+(?:\.\d+)?)px\]$/);
          if (mArb) {
            const n = Number(mArb[1]);
            if (n !== 0 && !scale.has(n)) {
              hits.push({ line: i + 1, tag, klass: t, kind: 'off-scale-jsx-arbitrary', value: `${n}px` });
            }
            continue;
          }
          // Default numeric: h-N ⇒ 4N px.
          const mDef = t.match(/^h-(\d+(?:\.\d+)?)$/);
          if (mDef) {
            const n = Number(mDef[1]) * 4;
            if (n !== 0 && !scale.has(n)) {
              hits.push({ line: i + 1, tag, klass: t, kind: 'off-scale-jsx-default', value: `${n}px` });
            }
            continue;
          }
          // h-full / h-auto / h-fit / h-screen etc. — accept (structural).
        }
      }
      // Inline style height.
      const styleMatch = attrSoup.match(/style\s*=\s*\{\{[^}]*\bheight\s*:\s*['"]?(\d+(?:\.\d+)?)(?:px)?['"]?/);
      if (styleMatch) {
        const n = Number(styleMatch[1]);
        if (n !== 0 && !scale.has(n)) {
          hits.push({ line: i + 1, tag, klass: `style=height:${n}px`, kind: 'off-scale-jsx-inline', value: `${n}px` });
        }
      }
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
  const scale = loadHeightScale();
  const cssFiles = [];
  const tsxFiles = [];
  walkFiles(SRC, cssFiles, new Set(['.css']));
  for (const r of [join(SRC, 'app'), join(SRC, 'components')]) {
    try { if (statSync(r).isDirectory()) walkFiles(r, tsxFiles, new Set(['.tsx', '.ts'])); } catch {}
  }

  const hits = new Set();
  const detailsByLoc = new Map();

  for (const f of cssFiles) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const found = scanCssControlHeights(scanned, scale);
    if (found.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    for (const h of found) {
      const loc = `${rel}:${h.line}`;
      hits.add(loc);
      if (!detailsByLoc.has(loc)) detailsByLoc.set(loc, []);
      detailsByLoc.get(loc).push({ ...h, source: 'css' });
    }
  }

  for (const f of tsxFiles) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const found = scanJsxControlHeights(scanned, scale);
    if (found.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    for (const h of found) {
      const loc = `${rel}:${h.line}`;
      hits.add(loc);
      if (!detailsByLoc.has(loc)) detailsByLoc.set(loc, []);
      detailsByLoc.get(loc).push({ ...h, source: 'jsx' });
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const scaleList = [...scale].sort((a, b) => a - b).join(', ');
    const n = writeBaseline(BASELINE, hits, `G-23b · pre-existing off-scale control heights · scale={${scaleList}}px (--ctl-* ∪ --sel-*) · bootstrap = DS-4 sweep target`, { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries · scale={${scaleList}}`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale control-height hit(s):`);
    for (const h of newHits) {
      const details = detailsByLoc.get(h) || [];
      const summary = details.map((d) => `${d.source}:${d.kind}=${d.klass ?? d.prop + ':' + d.value}`).join(', ');
      console.error(`  · ${h}  [${summary}]`);
    }
    const scaleList = [...loadHeightScale()].sort((a, b) => a - b).join(', ');
    console.error(`
${TAG} control-height must be on scale {${scaleList}}px (--ctl-{xs,sm,md,lg} ∪ --sel-{sm,md}).
Fix pattern:
  CSS  · .lp-btn { height: var(--ctl-md); }   (or another --ctl-*/--sel-* token)
  JSX  · <button className="h-ctl-md">…</button>   (bridged class · h-ctl-*/h-sel-*)
  JSX  · <button className="h-8">…</button>   (default Tailwind numeric on scale · e.g. h-6/7/8/10 = 24/28/32/40)
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${cssFiles.length} .css + ${tsxFiles.length} .tsx/.ts · 0 new · ${baseline.size} baseline · scale={${[...scale].sort((a, b) => a - b).join(', ')}}`);
  process.exit(0);
}
