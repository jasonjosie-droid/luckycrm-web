#!/usr/bin/env node
// kt-ds-orphan · K-DS-ARCH M4 · TWO-WAY · SOURCE: §DS-2 lô 6 · Phán ca 10 FIX
//
// INVARIANT (BD-05 · M4): the token namespace is COHERENT in both directions.
//
//   FORWARD  (declared but unused): every --<name> declared in L1/L2/L3 has
//            ≥1 `var(--<name>)` consumer under src/** + tailwind.config.ts
//            (the main L1 consumer — Phán ca 10 FIX #2 identified 40 of the
//            previous 67 "orphans" as false due to tailwind.config.ts being
//            missed). Consumer scan: `var(--<name>)` in src/**/*.{tsx,ts,css,
//            mjs} INCLUDING src/styles/ds-layers.css AND tailwind.config.ts.
//
//   REVERSE  (used but undeclared): every `var(--<name>)` under src/** +
//            tailwind.config.ts resolves to a declaration somewhere:
//            declarations = `--x:` in src/**/*.css (any layer) + `'--x':` /
//            "--x": style-object keys in .tsx/.ts. Any var() ref whose name
//            is not declared anywhere is a RED (silent dead pointer).
//
// BASELINE: kt-ds-orphan.txt · ratchet · captures today's forward orphans
// (L3 landed dark; DS-4 wires consumers) and today's reverse undeclared
// (legacy dead pointers to be swept). Both directions share one baseline;
// key encoding distinguishes them.
//
// Ⓜ RED→GREEN (reverse): add `<div style={{ background: 'var(--khong-ton-tai)' }} />`
//   to any .tsx ⇒ 1 new reverse hit ⇒ RED.
// Ⓜ RED→GREEN (forward): add `--test-unused: 1;` at L1 tail ⇒ 1 new forward hit ⇒ RED.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);
const ROOT       = join(__dirname, '..');
const GLOBALS    = join(ROOT, 'src', 'app', 'globals.css');
const DS_LAYERS  = join(ROOT, 'src', 'styles', 'ds-layers.css');
const TAILWIND   = join(ROOT, 'tailwind.config.ts');
const BASELINE   = join(__dirname, '__baselines__', 'kt-ds-orphan.txt');
const TAG        = '[kt-ds-orphan · M4 · two-way]';

const MARKERS = {
  L1: { begin: '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · begin ═══ */', end: '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · end ═══ */', file: GLOBALS },
  L2: { begin: '/* ═══ K-DS L2 · SEMANTIC · BẢN KHẮC · begin ═══ */',  end: '/* ═══ K-DS L2 · SEMANTIC · BẢN KHẮC · end ═══ */',  file: GLOBALS },
  L3: { begin: '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · begin ═══ */', end: '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · end ═══ */', file: DS_LAYERS },
};

// --- FORWARD: extract declared names from L1/L2/L3 markers ---------------
function extractLayerDecls() {
  const declared = new Map();  // name → { layer, file, line }
  for (const [layer, { begin, end, file }] of Object.entries(MARKERS)) {
    const src = readFileSync(file, 'utf8');
    const i = src.indexOf(begin);
    const j = src.indexOf(end);
    if (i < 0 || j < 0) continue;
    const linesBefore = src.slice(0, i + begin.length).split('\n').length;
    const bodyLines = src.slice(i + begin.length, j).split('\n');
    const relFile = relative(ROOT, file).replace(/\\/g, '/');
    for (let li = 0; li < bodyLines.length; li++) {
      const strippedLine = stripComments(bodyLines[li]);
      const re = /(?:^|[;\s{])(--[a-z0-9-]+)\s*:\s*[^;]/gi;
      let m;
      while ((m = re.exec(strippedLine)) !== null) {
        if (!declared.has(m[1])) declared.set(m[1], { layer, file: relFile, line: linesBefore + li });
      }
    }
  }
  return declared;
}
const layerDecls = extractLayerDecls();

// --- REVERSE: extract ALL declarations anywhere in src/**/*.css + style objects ---
function extractAllDecls() {
  const declared = new Set();
  // CSS declarations under src/
  const CSS_ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components'), join(ROOT, 'src', 'styles')];
  const cssFiles = [];
  function walkCss(dir) {
    let entries; try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const p = join(dir, name);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) walkCss(p);
      else if (extname(name) === '.css') cssFiles.push(p);
    }
  }
  for (const r of CSS_ROOTS) walkCss(r);
  for (const f of cssFiles) {
    const src = readFileSync(f, 'utf8');
    const stripped = stripComments(src);
    const re = /(?:^|[;\s{])(--[a-z0-9-]+)\s*:\s*[^;]/gi;
    let m;
    while ((m = re.exec(stripped)) !== null) declared.add(m[1]);
  }
  // Style-object keys in .tsx/.ts: `'--foo': …` or `"--foo": …`
  const CODE_ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')];
  const codeFiles = [];
  function walkCode(dir) {
    let entries; try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const p = join(dir, name);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) walkCode(p);
      else if (['.tsx', '.ts'].includes(extname(name))) codeFiles.push(p);
    }
  }
  for (const r of CODE_ROOTS) walkCode(r);
  for (const f of codeFiles) {
    const src = readFileSync(f, 'utf8');
    const stripped = stripComments(src);
    const re = /['"](--[a-z0-9-]+)['"]\s*:/gi;
    let m;
    while ((m = re.exec(stripped)) !== null) declared.add(m[1]);
  }
  return declared;
}
const ALL_DECLARED = extractAllDecls();

// --- Scan var(--name) references across src/** + tailwind.config.ts ------
const USAGE_ROOTS = [join(ROOT, 'src'), TAILWIND];
const USAGE_EXTS  = new Set(['.tsx', '.ts', '.css', '.mjs']);
const usageFiles = [];
function walk(dir) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (USAGE_EXTS.has(extname(name))) usageFiles.push(p);
  }
}
for (const r of USAGE_ROOTS) {
  let st; try { st = statSync(r); } catch { continue; }
  if (st.isDirectory()) walk(r);
  else usageFiles.push(r);
}

// Count consumers per layer-declared token; collect undeclared usages
const consumerCount = new Map();  // name → count
for (const n of layerDecls.keys()) consumerCount.set(n, 0);
const reverseHits = new Map();    // key `file:line:name` → { file, line, name }
for (const f of usageFiles) {
  const raw = readFileSync(f, 'utf8');
  const stripped = stripComments(raw);
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const re = /var\(\s*(--[a-z0-9-]+)/gi;
    let m;
    while ((m = re.exec(lines[i])) !== null) {
      const name = m[1];
      if (consumerCount.has(name)) consumerCount.set(name, consumerCount.get(name) + 1);
      if (!ALL_DECLARED.has(name) && !layerDecls.has(name)) {
        const key = `${rel}:${i + 1}:${name}`;
        if (!reverseHits.has(key)) reverseHits.set(key, { file: rel, line: i + 1, name });
      }
    }
  }
}

// --- Compose hit set (forward + reverse) with distinct keys --------------
// FWD key: `<file>:<line>` (declaration line — unique per token)
// REV key: `<file>:<line>:<name>` (usage line + name — unique per unresolved ref)
const hits = new Set();
const hitContent = new Map();  // key → content string for baseline row
for (const [name, count] of consumerCount.entries()) {
  if (count === 0) {
    const d = layerDecls.get(name);
    const key = `${d.file}:${d.line}`;
    hits.add(key);
    hitContent.set(key, `FWD · ${name} · declared in ${d.layer}, 0 consumer in src/** + tailwind.config.ts`);
  }
}
for (const [key, r] of reverseHits.entries()) {
  hits.add(key);
  hitContent.set(key, `REV · var(${r.name}) · used but not declared anywhere in src/**/*.css or style-object keys`);
}

// --- EXEMPTIONS · D329 · none (l2-25-bridge was decorative, per Phán ca 10 FIX) ---
export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'M4 · two-way: FWD declared but 0 consumer + REV used but 0 declaration', {
    rootDir: ROOT,
    getContent: (entry) => hitContent.get(entry) || '',
  });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}

const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
const fwdNew = newHits.filter((k) => !k.split(':')[2]);  // key `file:line` has 2 colon parts
const revNew = newHits.filter((k) => k.split(':').length >= 3 && k.includes(':--'));
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries fixed — rerun with UPDATE_KT_DS_BASELINES=1 to bump`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new outside baseline · FWD=${fwdNew.length} REV=${revNew.length}:`);
  for (const h of newHits) {
    const content = hitContent.get(h) || '';
    console.error(`  · ${h} · ${content}`);
  }
  console.error(`\n${TAG} FWD: wire a var() consumer, or delete the declaration. REV: declare the token in L1/L2/L3 or in the relevant .css/style object, or remove the var() ref.`);
  process.exit(1);
}

const fwdBaselineCount = [...baseline].filter((k) => !k.includes(':--')).length;
const revBaselineCount = [...baseline].filter((k) => k.includes(':--')).length;
console.log(`${TAG} PASS · ${layerDecls.size} L1/L2/L3 tokens declared · ${ALL_DECLARED.size} tokens declared anywhere · scanned ${usageFiles.length} file(s) · baseline FWD=${fwdBaselineCount} REV=${revBaselineCount} · 0 new`);
process.exit(0);
