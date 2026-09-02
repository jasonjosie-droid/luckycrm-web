#!/usr/bin/env node
// kt-ds-g24b-classname-override · K-DS-GUARD (KHUNG) · G-24b
//
// SOURCE: §DS-3 BỔ SUNG G-24b · DR-49 (shadcn: className cho BỐ CỤC, KHÔNG cho TẠO KIỂU) ·
// 43 button variants root cause per INTAKE §2 (consumer overrides color/text on .lp-btn).
//
// LUẬT (G-24b · DR-49): className tại consumer chỉ dùng cho BỐ CỤC (spacing, flex, grid,
// visibility). CẤM ghi đè MÀU / CHỮ / KÍCH THƯỚC của component chuẩn (.lp-btn, .card,
// .lp-table). Đây là gốc bệnh 43 button variants: mỗi consumer thêm text-white / bg-*/
// text-* / font-* tạo variant ẩn.
//
// Detection: any `.tsx` line containing (`.lp-btn` OR `<Button ` OR `.card` OR `.lp-table`)
// TOGETHER with a Tailwind color/text/font utility class in the same className.
//
// Ⓜ RED→GREEN:
//   RED   · add `className="lp-btn text-white bg-red-600"` in any .tsx
//   GREEN · remove color/text/font classes; use `variant="solid" palette="danger"` instead

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g24b-classname-override.txt');
const TAG = '[kt-ds-g24b-classname-override · G-24b]';

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (['.tsx', '.ts'].includes(extname(name))) files.push(p);
  }
}
for (const r of [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')]) {
  try { if (statSync(r).isDirectory()) walk(r); } catch {}
}

// Component markers whose consumer must not override color/text/font/bg
const COMPONENT_MARKERS = /(?:\.lp-btn|\.card\b|\.lp-table\b|<Button\s|<Card\s)/;
// Color/text overrides that violate the split. Match Tailwind classes.
const OVERRIDE_CLASSES = /\b(?:text-(?:white|black|slate|gray|zinc|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)|bg-(?:white|black|slate|gray|zinc|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)|font-(?:thin|light|normal|medium|semibold|bold|extrabold|black))(?:-\d{2,3})?\b/;

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (COMPONENT_MARKERS.test(ln) && OVERRIDE_CLASSES.test(ln)) {
      hits.add(`${rel}:${i + 1}`);
    }
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-24b · DR-49 · consumer override of component color/text/font', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new className override(s):`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} DR-49: className cho BỐ CỤC, KHÔNG cho TẠO KIỂU. Use variant/palette props on the component instead. This is the root cause of the 43 button variants.\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new override · ${baseline.size} baseline`);
process.exit(0);
