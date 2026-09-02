#!/usr/bin/env node
// kt-ds-g25-important · K-DS-GUARD (KHUNG) · G-25 · BD-08
//
// SOURCE: K-DS_PLAN §2.1 BD-08 (@layer + :where() ⇒ !important KHÔNG BAO GIỜ cần)
// UI_LAW §1.3 S-12 (bóng) related · §DS-3 BỔ SUNG table row G-25 · D336 cơ chế ⑤.
//
// LUẬT (BD-08): Mọi CSS thành phần nằm trong `@layer`, và selector thành phần
// dùng `:where(...)` để độ đặc hiệu bằng 0. Hệ quả bắt buộc: utility luôn thắng
// được, nên `!important` KHÔNG BAO GIỜ cần tới. Dùng `!important` để thắng CSS
// của chính mình ⇒ BLOCK — đó là triệu chứng thiếu layer, không phải giải pháp.
//
// Đo daisyUI: 61/61 file component dùng @layer, 0 !important.
//
// Ⓜ RED→GREEN (dán RAW trong ship report §Ⓜ):
//   RED   · thêm một dòng `color: red !important;` vào bất kỳ .css nào dưới src/
//         · chạy `node tests/kt-ds-g25-important.test.mjs` → EXIT 1 · liệt kê hit mới
//   GREEN · gỡ dòng đó ra
//         · chạy lại → EXIT 0
//
// Baseline: pre-existing `!important` occurrences ratchet to shrink-only. Env
// UPDATE_KT_DS_BASELINES=1 to regenerate (deliberate acknowledgment only).

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g25-important.txt');
const TAG = '[kt-ds-g25-important · G-25]';

// Walk .css files under src/
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (extname(name).toLowerCase() === '.css') files.push(p);
  }
}
walk(SRC);

// Scan for !important (case-insensitive, per CSS spec accepts !IMPORTANT / ! important variants)
const RX_IMPORTANT = /!\s*important\b/gi;
const hits = new Set();
for (const f of files) {
  let raw;
  try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  // Strip block comments so !important inside /* ... */ doesn't fire
  const scanned = stripComments(raw);
  const lines = raw.split('\n');
  const scannedLines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < scannedLines.length; i++) {
    if (RX_IMPORTANT.test(scannedLines[i])) {
      hits.add(`${rel}:${i + 1}`);
    }
    RX_IMPORTANT.lastIndex = 0;
  }
}

// EXEMPTIONS · D329 · R8. None declared for G-25 in KHUNG scope.
export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS self-check: ${err.message}`);
  process.exit(1);
}

// Ratchet
if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-25 · BD-08 · pre-existing !important in .css; ratchet only', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`);
  process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) {
  console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries no longer match — rerun with UPDATE_KT_DS_BASELINES=1 to bump.`);
  for (const f of fixed.slice(0, 5)) console.warn(`  · fixed: ${f}`);
  if (fixed.length > 5) console.warn(`  · … and ${fixed.length - 5} more`);
}
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new !important violation(s) outside baseline (scanned ${files.length} .css file):`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`
${TAG} BD-08: mọi CSS thành phần trong @layer + selector :where() ⇒ !important KHÔNG bao giờ cần.
Dùng !important để thắng CSS của chính mình = triệu chứng thiếu layer, không phải giải pháp.
Cách sửa: chuyển selector vào @layer components (hoặc utilities); dùng :where(...) để độ
đặc hiệu = 0; utility Tailwind sẽ thắng mà không cần !important.
`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} .css file · 0 new hit · ${baseline.size} baseline entries`);
process.exit(0);
