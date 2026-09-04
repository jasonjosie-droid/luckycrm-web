#!/usr/bin/env node
// kt-ds-g22b-ink-opaque · K-DS-GUARD (NGƯỠNG) · G-22b
//
// SOURCE: §DS-3 BỔ SUNG G-22b · D338 (neutral text as alpha over surface, not
//        opaque grey · candidate reversal of FIX-E) · K-DS_EXECUTOR "Phán ca 9
//        · LÔ 0-S" guard sequence · #3 of 10.
//
// LUẬT (G-22b): neutral ink token declarations in globals.css (--text-* and
// --fg-*) MUST resolve to an ALPHA-channel value — either an alpha rgb/hsl
// literal (`rgb(0 0 0 / 0.65)`, `rgba(...)`, `hsl(... / a)`), a `color-mix(...)`
// expression, or a `var()` chain that ultimately points at one of those forms.
// Opaque hex (`#525252`) or opaque rgb/hsl without alpha (`rgb(82,82,82)`) is
// forbidden — that was the FIX-E shape D338 reversed. Alpha over surface lets
// the same token render appropriately over any surface (paper, panel, sunken)
// without duplicating a per-surface opaque grey.
//
// Ⓜ RED→GREEN (fixture-driven via pure fn · no src/ mutation):
//   RED   · call scanForOpaqueInk() with a fragment declaring
//           `--fg-muted: #525252;` (matches the exact Ⓜ example in §DS-3
//           BỔ SUNG G-22b) → returns 1 hit
//   GREEN · change to `--fg-muted: rgb(0 0 0 / 0.65);` → returns 0 hits
//
// Bootstrap baseline: whatever opaque --text-*/--fg-* declarations currently
// exist in globals.css. That set IS the DS-4 red map for the D338 rewrite;
// the sweep migrates each site off opaque hex toward alpha-over-surface.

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g22b-ink-opaque.txt');
const TAG = '[kt-ds-g22b-ink-opaque · G-22b]';

// Walk src/**/*.css per MASTER notice 03/09 (DS-2 lô 4 will introduce
// ds-layers.css · guards must not hard-code globals.css). --text-*/--fg-*
// declarations should live only in globals.css by §5, but any .css declaring
// one and pointing at an opaque colour is a D338 violation wherever it lands.
function walkCss(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkCss(p, out);
    else if (extname(name).toLowerCase() === '.css') out.push(p);
  }
}

// Any declaration whose direct value is opaque or resolves via var() chain to
// opaque. Alpha forms accepted: rgba(), hsla(), rgb() / hsl() with '/' alpha
// separator, color-mix(), or a var() chain to any of those.
// Opaque forms flagged: #hex (3/6/8-digit; 8-digit with FF alpha counts opaque),
// rgb()/hsl() without '/', var() chain terminating at any of the above.

// Pure fn: given a CSS text (should be comment-stripped for real files; short
// synthetic fragments pass straight through), return
//   Array<{ line, name, value, reason }>
// for every --text-*/--fg-* declaration that resolves to an opaque colour.
// Transitive resolution walks the local declaration map up to 8 hops (guards
// against pathological cycles).
export function scanForOpaqueInk(cssText) {
  const lines = cssText.split('\n');
  // Multiple declarations may sit on ONE line (globals.css packs whole scales
  // that way: `--n-0:#fff; --n-25:#fafafa; …`). Parse each `--name: value;`
  // occurrence, not just the first per line — otherwise `--n-900` on the tail
  // of the `--n-600 --n-700 --n-800 --n-900` line is invisible to var() chain
  // resolution and every `var(--n-900)` reference reads as "chain broken".
  const rxDeclGlobal = /(--[a-z][a-z0-9-]*)\s*:\s*([^;]+?)\s*(?=;|$)/gi;
  const decls = new Map(); // name → { line, value }
  for (let i = 0; i < lines.length; i++) {
    let m;
    rxDeclGlobal.lastIndex = 0;
    while ((m = rxDeclGlobal.exec(lines[i])) !== null) {
      if (!decls.has(m[1])) decls.set(m[1], { line: i + 1, value: m[2].trim() });
    }
  }

  function classifyValue(value, hopsLeft) {
    if (hopsLeft <= 0) return { opaque: false, reason: 'var-chain cycle or too deep' };
    const v = value.trim();
    // Alpha forms
    if (/^rgba\s*\(/i.test(v)) return { opaque: false, reason: 'rgba()' };
    if (/^hsla\s*\(/i.test(v)) return { opaque: false, reason: 'hsla()' };
    if (/^(?:rgb|hsl)\s*\([^)]*\/\s*[^)]+\)/i.test(v)) return { opaque: false, reason: 'rgb/hsl with alpha' };
    if (/^color-mix\s*\(/i.test(v)) return { opaque: false, reason: 'color-mix()' };
    // #hex — opaque unless 8-digit with alpha != FF/ff
    const mHex = v.match(/^#([0-9a-f]{3,8})\b/i);
    if (mHex) {
      const h = mHex[1];
      if (h.length === 4 || h.length === 8) {
        // Has alpha channel; only opaque when alpha is F/f (or FF)
        const alpha = h.length === 4 ? h[3] : h.slice(6, 8);
        const allF = /^f+$/i.test(alpha);
        return { opaque: allF, reason: allF ? '#hex 8-digit alpha=FF' : '#hex with alpha' };
      }
      return { opaque: true, reason: '#hex opaque' };
    }
    // rgb()/hsl() without '/'
    if (/^(?:rgb|hsl)\s*\(/i.test(v)) return { opaque: true, reason: 'rgb/hsl without alpha slash' };
    // var(--X) — resolve transitively
    const mVar = v.match(/^var\(\s*(--[a-z][a-z0-9-]*)/i);
    if (mVar) {
      const nested = decls.get(mVar[1]);
      if (!nested) return { opaque: false, reason: `var(${mVar[1]}) undefined locally (assume alpha-safe · L2 alias)` };
      return classifyValue(nested.value, hopsLeft - 1);
    }
    // Keyword or other — assume alpha-safe (currentColor, transparent, inherit, etc.)
    return { opaque: false, reason: 'keyword / non-color / assume alpha-safe' };
  }

  const hits = [];
  for (const [name, { line, value }] of decls.entries()) {
    if (!/^--(?:text|fg)(?:-|$)/.test(name)) continue;
    const result = classifyValue(value, 8);
    if (result.opaque) hits.push({ line, name, value, reason: result.reason });
  }
  return hits;
}

// Top-level EXEMPTIONS + runner (R8/D329 pairing).
// K-TEXT-ALPHA-SWEEP Wave 1 · D352 (MULTI:2 · exemption mechanism 1 of 2) · two
// exemptions for D335 `-on` companion tokens. Mechanism 2 lives in
// tests/kt-ui-law.test.mjs (G-15 allowlist) + tests/theme-guard.test.mjs (§1d
// allowlist). Both mechanisms honor D329 discipline (runnable verify()).
// D338 GUARD (verbatim): "dùng alpha cho chữ TRÊN NỀN ĐẶC tối (nơi alpha đen biến
// mất) ⇒ FIX, chỗ đó vẫn cần token `-on` tường minh (D335). Hai cơ chế bổ sung
// nhau, không thay nhau." — the two --text-on-* tokens below are the D335
// companion mechanism, LEGITIMATE opaque per D338 boundary, not FIX-E patches.
//
// Each verify() reads globals.css and asserts the -on declaration still exists
// in its D335 companion shape. If future refactor deletes the declaration or
// changes its RHS away from the -on companion contract, verify returns false
// ⇒ assertExemptions throws ⇒ guard RED (per D329 anti-drift principle: an
// exemption whose condition has been COLLECTED must FAIL, not silently pass).
const GLOBALS_CSS = join(SRC, 'app', 'globals.css');
function readGlobals() { return readFileSync(GLOBALS_CSS, 'utf8'); }
export const EXEMPTIONS = [
  {
    id: 'text-on-solid',
    condition: 'D335 companion opaque token — white text on solid/dark backgrounds (--action-primary-bg accent-700, chip focal, badge solids). Alpha-black disappears on dark solids per D338 ranh giới clause; -on tường minh is the D335 mechanism this token exists to serve.',
    verify: () => /--text-on-solid\s*:\s*var\(\s*--n-0\s*\)\s*;/.test(readGlobals()),
  },
  {
    id: 'text-on-console',
    condition: 'D335 companion opaque token — monochrome console text on --surface-console (dark terminal aesthetic, BulkGenerator log viewer). Alpha-black would fade on the console background per D338 boundary; the console pair (--surface-console + --text-on-console) is the D335 tường-minh companion for this dark surface.',
    verify: () => /--text-on-console\s*:\s*var\(\s*--console-fg\s*\)\s*;/.test(readGlobals()),
  },
];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}
// Name-based filter: hits whose token name matches an EXEMPTIONS.id (with `--`
// prefix) are dropped from the scan set. This is what carries the exemption
// through the ratchet — assertExemptions above proves the -on companion state
// still holds (D329), and this Set removes those tokens from the guarded set so
// the baseline can reach 0. Removing an entry from EXEMPTIONS shrinks this Set
// automatically ⇒ the token re-enters scan ⇒ baseline miss ⇒ RED.
export const EXEMPT_NAMES = new Set(EXEMPTIONS.map((e) => `--${e.id}`));

const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsMain) {
  const files = [];
  walkCss(SRC, files);
  const hits = new Set();
  const violationsByFile = new Map();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const violations = scanForOpaqueInk(scanned);
    if (violations.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    const kept = violations.filter((v) => !EXEMPT_NAMES.has(v.name));
    if (kept.length === 0) continue;
    violationsByFile.set(rel, kept);
    for (const v of kept) hits.add(`${rel}:${v.line}`);
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-22b · pre-existing --text-*/--fg-* opaque colour declarations (bootstrap = DS-4 red map · D338 rewrite target)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new --text-*/--fg-* opaque declaration(s):`);
    for (const h of newHits) {
      const idx = h.lastIndexOf(':');
      const rel = h.slice(0, idx);
      const line = Number(h.slice(idx + 1));
      const vs = violationsByFile.get(rel) || [];
      const v = vs.find((x) => x.line === line);
      const detail = v ? ` (${v.name} = ${v.value} · ${v.reason})` : '';
      console.error(`  · ${h}${detail}`);
    }
    console.error(`
${TAG} D338: neutral text/fg tokens MUST render as alpha over surface, not opaque grey.
Fix: replace #hex or rgb() with the alpha form:
  --fg-muted: rgb(0 0 0 / 0.65);        (or point at an --ink-* alpha primitive)
  --text-secondary: var(--ink-2);       (same effect via the shared alpha token)
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} .css file · 0 new opaque ink · ${baseline.size} baseline`);
  process.exit(0);
}
