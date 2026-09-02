#!/usr/bin/env node
// kt-ds-g28-focus-within · K-DS-GUARD (KHUNG) · G-28 · BD-14
//
// SOURCE: §DS-3 BỔ SUNG G-28 · BD-14 · DR-13 (premium-lib: :focus-within đặt trên
// KHUNG BAO, không trên <input>) · DR-43 (Chakra: focus-ring là style CÓ TÊN dùng chung).
//
// LUẬT (G-28 · BD-14): The `:focus-within` pseudo-class must sit on the WRAPPING
// container (the field frame that holds label + input + helper). Placing it on
// `<input>` itself defeats the purpose — the framing is what tells the user "you
// are here"; `<input>` already has `:focus`.
//
// Detection (CSS): a selector matching `input:focus-within` or `<input>[...]:focus-within`.
// Detection (JSX): `focus-within:` Tailwind variant applied to `<input`.
//
// Ⓜ RED→GREEN:
//   RED   · CSS: `input:focus-within { border: 2px solid red; }` OR
//         · JSX: `<input className="focus-within:border-red-500">`
//   GREEN · move focus-within to the parent wrapper element

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g28-focus-within.txt');
const TAG = '[kt-ds-g28-focus-within · G-28 · BD-14]';

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (['.tsx', '.ts', '.css'].includes(extname(name))) files.push(p);
  }
}
for (const r of [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')]) {
  try { if (statSync(r).isDirectory()) walk(r); } catch {}
}

// CSS: `input:focus-within` or `input[type=text]:focus-within`
const RX_CSS_INPUT_FW = /\binput(?:\[[^\]]*\])?\s*:focus-within/;
// JSX: `<input className="... focus-within:..." ...>` — on the SAME <input> tag
// (single-line proxy: `<input` and `focus-within:` on same line)
const RX_JSX_INPUT_FW = /<input\b[^>]*focus-within:/;

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const isCss = f.endsWith('.css');
  for (let i = 0; i < lines.length; i++) {
    if (isCss) {
      if (RX_CSS_INPUT_FW.test(lines[i])) hits.add(`${rel}:${i + 1}`);
    } else {
      if (RX_JSX_INPUT_FW.test(lines[i])) hits.add(`${rel}:${i + 1}`);
    }
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-28 · BD-14 · :focus-within on <input> vs wrapper', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new :focus-within on <input>:`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} BD-14: move :focus-within to the wrapping field container (frame that holds label+input+helper). <input> uses :focus alone; wrapper uses :focus-within.\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new · ${baseline.size} baseline`);
process.exit(0);
