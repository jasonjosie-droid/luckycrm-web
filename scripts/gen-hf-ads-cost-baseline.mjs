// HF-1 · V7 · sinh baseline điểm render cho 4 field D208.
//
// Chạy 1 lần: `node scripts/gen-hf-ads-cost-baseline.mjs` → ghi
// `tests/fixtures/hf-ads-cost-renders.baseline.json`. Guard test đọc
// bằng CÙNG scan logic (import từ file này).
//
// §3.3 luật 1 · 🟥 CẤM gõ tay. Baseline chỉ được CO (xoá mục khi render
// bị gỡ); thêm mục ⇒ guard ĐỎ.

import { readdirSync, readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

// 4 field D208 · grain-explicit names cho netCost family.
export const HF1_FIELDS = /** @type {const} */ ([
  'netCostWorkspaceUsd',
  'netCostOfferUsd',
  'netCostAccrualUsd',
  'adsSpendAccrualUsd',
]);

/**
 * Scan .tsx files recursively under src/app + src/components để tìm điểm
 * render 4 field. Định nghĩa "render site": dòng có literal token field
 * xuất hiện trong file .tsx (bao gồm mọi context — prop passing, destructure,
 * type declaration, JSX interpolation). Bao trọn "chỗ code chạm field" ở
 * bề mặt UI — thêm render mới sẽ tăng ít nhất một dòng, guard bắt được.
 *
 * @returns {Array<{ file: string, line: number, field: string }>}
 */
export function scanRenderSites() {
  const roots = [
    join(ROOT, 'src', 'app'),
    join(ROOT, 'src', 'components'),
  ];
  /** @type {Array<{file: string, line: number, field: string}>} */
  const hits = [];
  for (const root of roots) walk(root, hits);
  hits.sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    return a.field < b.field ? -1 : 1;
  });
  return hits;
}

function walk(dir, hits) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    if (e && e.code === 'ENOENT') return;
    throw e;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      walk(full, hits);
      continue;
    }
    if (!e.name.endsWith('.tsx')) continue;
    scanFile(full, hits);
  }
}

function scanFile(fullPath, hits) {
  const rel = relative(ROOT, fullPath).split('\\').join('/');
  const lines = readFileSync(fullPath, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const field of HF1_FIELDS) {
      const re = new RegExp(`\\b${field}\\b`);
      if (re.test(line)) hits.push({ file: rel, line: i + 1, field });
    }
  }
}

// CLI entry point — chỉ chạy khi invoke trực tiếp, không khi import.
const isDirect = import.meta.url === `file://${process.argv[1].split('\\').join('/')}`
              || process.argv[1].endsWith('gen-hf-ads-cost-baseline.mjs');
if (isDirect) {
  const hits = scanRenderSites();
  const out = join(ROOT, 'tests', 'fixtures', 'hf-ads-cost-renders.baseline.json');
  mkdirSync(dirname(out), { recursive: true });
  // 🟥 HF-ATLAS bài học (project_kt_hf_atlas_shipped · 20/08): strip
  // `generatedAt`/`gitSha` khỏi artifact SINH RA — mỗi lần regen sinh diff
  // timestamp dù content không đổi. Guard so tập `hits` nên không vỡ; nhưng
  // ai chạy để CO baseline sẽ kéo dòng rác. RULE-5 cấm backlog — đóng ở
  // gốc (generator), không để lại.
  writeFileSync(out, JSON.stringify({
    fields: [...HF1_FIELDS],
    count: hits.length,
    hits,
  }, null, 2) + '\n');
  console.log(`[gen-hf-ads-cost-baseline] wrote ${hits.length} hits to ${relative(ROOT, out)}`);
}
