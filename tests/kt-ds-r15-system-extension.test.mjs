#!/usr/bin/env node
// kt-ds-r15-system-extension · K-DS-GUARD (KHUNG) · R15
//
// SOURCE: §DS-3 BỔ SUNG R15 · DR-37 · Ant Design "theme không diễn đạt được qua các
// tầng chính thức ⇒ coi đó là MỞ RỘNG HỆ THỐNG, không phải style một trang".
//
// LUẬT (R15): A .css file scoped to a single route (i.e. living inside src/app/... and
// only imported by ONE page/layout) is a signal that a route-specific need bypassed the
// L1/L2/L3/L4 layers. If a visual need cannot be expressed via those tiers, that is an
// application to EXTEND the system (STOP+notify · MASTER phán · new D-record · added
// to L1/L2/L3/L4 with a guard). A per-route .css file is that request UNFILED — it is
// route-scoped design that leaks CSS specificity into the app.
//
// Detection: any .css file under `src/app/**/` (route directories) that is NOT
// `globals.css`. Baseline captures pre-existing files (currently fund-workspace.css).
// New per-route .css files fail the guard until an R15 D-record permits them.

import { readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const APP = join(ROOT, 'src', 'app');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-r15-system-extension.txt');
const TAG = '[kt-ds-r15-system-extension · R15]';

const cssFiles = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (name.toLowerCase().endsWith('.css') && name.toLowerCase() !== 'globals.css') {
      cssFiles.push(p);
    }
  }
}
try { if (statSync(APP).isDirectory()) walk(APP); } catch {}

const hits = new Set();
for (const f of cssFiles) {
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  hits.add(`${rel}:1`);   // line 1 as a placeholder; the whole file is the violation
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'R15 · per-route .css under src/app/** (not globals.css)', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries (per-route .css removed — good)`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new per-route .css file(s):`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} R15: a per-route .css means a visual need bypassed L1-L4. STOP+notify MASTER — file a D-record + extend the tier system + add a guard. Do NOT solve this with a route-scoped CSS file.\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned src/app/** · 0 new per-route .css · ${baseline.size} baseline`);
process.exit(0);
