// §LABEL-REGISTRY · khối ④ · D272 · guard chiều ngược (D203 hai vế).
//
// Bảng MONEY_LABELS trong src/lib/field-registry.ts là NGUỒN chuỗi cho mọi
// bề mặt render tiền aggregate. Guard này khép "one missed surface is exactly
// how two names for one quantity comes back" (D272 GUARD):
//
//   L1 · CẤU TRÚC · MONEY_LABELS mang đủ 6 entry, mỗi entry đủ {key, label, not,
//        source}; MONEY_LABELS_EXPECTED khớp từng label (render-nguyên-chữ).
//   L2 · CHIỀU NGƯỢC · quét src/**/*.tsx (strip cả 3 loại comment) — 0 literal
//        trùng label bảng NGOÀI src/lib/field-registry.ts và whitelist duy nhất
//        src/lib/permissions/registry.ts (phán MASTER · §16256 P1).
//        Nhãn ĐA-TỪ (Total Ads · Total Pay · Total Bonus · Ads Cost · Hoa hồng)
//        match substring word-boundary. Nhãn MỘT-TỪ (ROI) chỉ match VỊ-TRÍ-NHÃN
//        (JSX text node nguyên vẹn · label:/label= · <th>…</th> · push()).
//   L3 · CẠNH THẬT · các file bề mặt render đã touch ở khối này import
//        MONEY_LABELS từ @/lib/field-registry (D272 · một chỗ khai).
//
// Đọc SOURCE thật bằng readFileSync (D281 · CẤM import rồi assert giá trị).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const REGISTRY_FILE = 'src/lib/field-registry.ts';
const WHITELIST_FILE = 'src/lib/permissions/registry.ts'; // P1 · vùng quyền · lượt riêng.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assertT(cond, msg) { cond ? ok(msg) : bad(msg); }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('\n▶ §LABEL-REGISTRY · guard chiều ngược (D272 · D203 · D281)');

// ═══════════════════════════════════════════════════════════════════════════
// §0 · SENTINEL · runner đã chạy file này
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §0 · sentinel · runner execution proof');
eq(42, 42, '(sentinel) file được runner chạy · pass counter > 0');

// ═══════════════════════════════════════════════════════════════════════════
// §L1 · CẤU TRÚC · MONEY_LABELS + MONEY_LABELS_EXPECTED
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §L1 · CẤU TRÚC · MONEY_LABELS + MONEY_LABELS_EXPECTED');

const registrySrc = readFileSync(join(ROOT, REGISTRY_FILE), 'utf8');

// Parse tối thiểu: mỗi entry key: { key: '...', label: '...', not: '...', source: '...' }.
// CẤM eval — regex neo cấu trúc là đủ (D281 tinh thần).
const ENTRY_KEYS = ['totalAds', 'totalPay', 'totalBonus', 'adsCost', 'roi', 'hoaHong'];

// L1a · MONEY_LABELS mang đúng 6 entry (mỗi entry một khối {..}).
const bodyMatch = registrySrc.match(/export const MONEY_LABELS[\s\S]+?^}\s*;/m);
assertT(!!bodyMatch, 'L1a · export const MONEY_LABELS tồn tại');
const body = bodyMatch ? bodyMatch[0] : '';

// L1b · mỗi entry đủ 4 field không rỗng.
// String literal regex: chấp nhận `'...'` hoặc `"..."` với escape `\'`/`\"`,
// KHÔNG cấm embedded quote (vd. `not: '"Chia hoa hồng" — ...'`).
const STR_LIT = String.raw`('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")`;

for (const k of ENTRY_KEYS) {
  // Neo entry: `<key>:` mở khối, sau đó tìm key/label/not/source.
  const entryRe = new RegExp(`\\b${k}:\\s*\\{([\\s\\S]*?)\\n\\s{2,}\\}`);
  const em = body.match(entryRe);
  assertT(!!em, `L1b · entry ${k} tồn tại trong MONEY_LABELS`);
  if (!em) continue;
  const entryBody = em[1];
  for (const field of ['key', 'label', 'not', 'source']) {
    const fre = new RegExp(`\\b${field}:\\s*${STR_LIT}`);
    const fm = entryBody.match(fre);
    assertT(!!fm, `L1b · entry ${k}.${field} không rỗng`);
    if (!fm) continue;
    // Nội dung thô đã trừ 2 dấu đóng-mở (không unescape — chỉ đo độ dài để chống '—').
    const inner = fm[1].slice(1, -1);
    if (field === 'not') {
      assertT(inner.length >= 8, `L1b · entry ${k}.not có nội dung thật (≥8 ký tự) — cấm '—'`);
    }
    if (field === 'source') {
      assertT(inner.length >= 3, `L1b · entry ${k}.source có D-id / GLOSSARY ref — cấm '—'`);
    }
  }
}

// L1c · MONEY_LABELS_EXPECTED khớp từng label (render-nguyên-chữ).
// Vế 2 D203: bảng đổi label ⇒ EXPECTED phải đổi cùng lúc; đột biến ⓓ chứng minh.
const EXPECTED = {
  totalAds:   'Total Ads',
  totalPay:   'Total Pay',
  totalBonus: 'Total Bonus',
  adsCost:    'Ads Cost',
  roi:        'ROI',
  hoaHong:    'Hoa hồng',
};
for (const [k, v] of Object.entries(EXPECTED)) {
  const labelRe = new RegExp(`\\b${k}:\\s*\\{[^}]*?\\blabel:\\s*['\"]([^'\"]+)['\"]`);
  const lm = body.match(labelRe);
  if (!lm) { bad(`L1c · không parse được label của ${k}`); continue; }
  eq(lm[1], v, `L1c · MONEY_LABELS.${k}.label = expected`);
}

// L1d · MONEY_LABELS_EXPECTED xuất hiện cùng file · giá trị khớp EXPECTED.
const expectedBlock = registrySrc.match(/export const MONEY_LABELS_EXPECTED[\s\S]+?^}\s*as const;/m);
assertT(!!expectedBlock, 'L1d · export const MONEY_LABELS_EXPECTED tồn tại');
if (expectedBlock) {
  for (const [k, v] of Object.entries(EXPECTED)) {
    const re = new RegExp(`\\b${k}:\\s*['\"]([^'\"]+)['\"]`);
    const m = expectedBlock[0].match(re);
    if (!m) { bad(`L1d · MONEY_LABELS_EXPECTED.${k} thiếu`); continue; }
    eq(m[1], v, `L1d · MONEY_LABELS_EXPECTED.${k}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// §L2 · CHIỀU NGƯỢC · quét src/**/*.tsx (strip comments D264)
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §L2 · CHIỀU NGƯỢC · grep nhãn ngoài MONEY_LABELS (strip comments)');

// stripComments · gỡ ba loại: `//` line · `/* ... */` block · `{/* ... */}` JSX.
// Đơn giản: xử lý `/* ... */` (bao cả JSX form vì có `/*`) rồi `//` cuối dòng.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, ''); // block + JSX (bao trọn `/*...*/`)
  out = out.replace(/^\s*\/\/.*$/gm, '');         // line comment nguyên dòng
  out = out.replace(/(\S)\s*\/\/[^\n]*/g, '$1');  // line comment cuối dòng
  return out;
}

function walkTsx(dir, files = []) {
  const excludeDirs = new Set(['node_modules', '.next', 'dist', 'build', 'coverage']);
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return files; }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (!excludeDirs.has(e.name)) walkTsx(full, files);
      continue;
    }
    if (e.name.endsWith('.tsx')) files.push(full);
  }
  return files;
}

// Nhãn đa-từ · substring word-boundary.
const MULTI_WORD = ['Total Ads', 'Total Pay', 'Total Bonus', 'Ads Cost', 'Hoa hồng'];
// Nhãn một-từ · chỉ vị-trí-nhãn (JSX text nguyên vẹn · label:/label= · <th>…</th> · push).
// Vị-trí-nhãn regex mẫu:
//   > ROI <          (JSX text node nguyên vẹn)
//   label: 'ROI'     (data prop) · label: "ROI" · label={'ROI'} · label={"ROI"}
//   label="ROI"      (JSX attr) · label='ROI'
//   push('ROI')      (mảng nhãn) · push("ROI")
const ONE_WORD = 'ROI';

function makeMultiWordRe(label) {
  // word-boundary: dấu không phải chữ/số/gạch dưới trước/sau cụm.
  // Escape ký tự đặc biệt cho regex (có khoảng trắng OK).
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // \S ở đầu/cuối chấp nhận chữ Unicode (Vietnamese). Dùng lookahead/behind ranh giới lỏng.
  return new RegExp(`(^|[^A-Za-z0-9À-ỹ_])${esc}(?![A-Za-z0-9À-ỹ_])`, 'g');
}

const OneWordPositionRes = [
  /(^|[^A-Za-z0-9_])>\s*ROI\s*</g,                          // JSX text node
  /(^|[^A-Za-z0-9_])label\s*[:=]\s*['"]ROI['"]/g,            // label:/label=
  /(^|[^A-Za-z0-9_])label\s*=\s*\{\s*['"]ROI['"]\s*\}/g,     // label={'ROI'}
  /(^|[^A-Za-z0-9_])push\(\s*['"]ROI['"]\s*\)/g,             // push('ROI')
];

const relREGISTRY = REGISTRY_FILE.split('\\').join('/');
const relWHITELIST = WHITELIST_FILE.split('\\').join('/');

const tsxFiles = walkTsx(join(ROOT, 'src'));
let l2Violations = [];
let l2WhitelistHits = { file: relWHITELIST, hits: 0, labels: {} };

for (const full of tsxFiles) {
  const rel = relative(ROOT, full).split('\\').join('/');
  if (rel === relREGISTRY) continue; // bảng ở đây — không cấm ở nguồn.

  const raw = readFileSync(full, 'utf8');
  const src = stripComments(raw);

  const hitsInFile = [];
  for (const lbl of MULTI_WORD) {
    const re = makeMultiWordRe(lbl);
    const matches = src.match(re);
    if (matches && matches.length > 0) hitsInFile.push({ label: lbl, count: matches.length });
  }
  for (const re of OneWordPositionRes) {
    const matches = src.match(re);
    if (matches && matches.length > 0) {
      // Gộp mọi vị-trí ROI thành 1 nhãn thống nhất.
      const existing = hitsInFile.find((h) => h.label === ONE_WORD);
      if (existing) existing.count += matches.length;
      else hitsInFile.push({ label: ONE_WORD, count: matches.length });
    }
  }

  if (hitsInFile.length === 0) continue;

  if (rel === relWHITELIST) {
    // Whitelist duy nhất — ghi số, không tính vi phạm (P1).
    l2WhitelistHits.hits = hitsInFile.reduce((n, h) => n + h.count, 0);
    l2WhitelistHits.labels = Object.fromEntries(hitsInFile.map((h) => [h.label, h.count]));
    continue;
  }

  l2Violations.push({ file: rel, hits: hitsInFile });
}

if (l2Violations.length === 0) {
  ok(`L2 · 0 literal ngoài field-registry.ts + whitelist (${tsxFiles.length} file .tsx quét)`);
} else {
  bad(`L2 · ${l2Violations.length} file có literal nhãn tiền — CHIỀU NGƯỢC hở`);
  for (const v of l2Violations.slice(0, 30)) {
    const lbls = v.hits.map((h) => `${h.label}×${h.count}`).join(' · ');
    console.log(`    ✗ ${v.file}  ${lbls}`);
  }
}

// Whitelist khai · lý do · số hit hiện tại (P1 · ranh giới có chủ đích).
console.log(`  · whitelist ${l2WhitelistHits.file}: ${l2WhitelistHits.hits} hit (permission registry · vùng quyền · lượt riêng)`);
if (Object.keys(l2WhitelistHits.labels).length > 0) {
  const detail = Object.entries(l2WhitelistHits.labels).map(([k, v]) => `${k}×${v}`).join(' · ');
  console.log(`    (${detail})`);
}

// ═══════════════════════════════════════════════════════════════════════════
// §L3 · CẠNH THẬT · các file touch đã import MONEY_LABELS
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §L3 · CẠNH THẬT · file touch import MONEY_LABELS');

const TOUCHED = [
  'src/app/(dash)/accounts/[cid]/page.tsx',
  'src/app/(dash)/accounts/AccountsTableClient.tsx',
  'src/app/(dash)/accounts/page.tsx',
  'src/app/(dash)/affiliate-offers/page.tsx',
  'src/app/(dash)/analytics-hub/net-profit/page.tsx',
  'src/app/(dash)/analytics-hub/net-profit/_components/FourTile.tsx',
  'src/app/(dash)/analytics-hub/net-profit/_components/WaterfallChart.tsx',
  'src/app/(dash)/analytics-hub/top-projects/page.tsx',
  'src/app/(dash)/analytics-hub/total-pay/page.tsx',
  'src/app/(dash)/analytics-hub/total-ads/page.tsx',
  'src/app/(dash)/analytics-hub/_components/TabBar.tsx',
  'src/app/(dash)/dashboard/widgets/SubTileW2.tsx',
  'src/app/(dash)/dashboard/widgets/SubTileW3.tsx',
  'src/app/(dash)/dashboard/widgets/TopProjectsW11.tsx',
  'src/app/(dash)/employees/leaderboard/_components/LeaderboardTable.tsx',
  'src/app/(dash)/expenses/page.tsx',
  'src/app/(dash)/strategy-matrix/_components/CellDrillDrawer.tsx',
  'src/app/(dash)/treasury/fund/FundWorkspace.tsx',
  'src/app/(dash)/treasury/reconciliation/ReconciliationWorkspace.tsx',
  'src/components/cockpit/OfferCockpitView.tsx',
];

const importRe = /import\s*\{[^}]*\bMONEY_LABELS\b[^}]*\}\s*from\s*['"]@\/lib\/field-registry['"]/;
let l3Missing = 0;
for (const rel of TOUCHED) {
  const full = join(ROOT, rel);
  let src;
  try { src = readFileSync(full, 'utf8'); }
  catch { bad(`L3 · file không đọc được: ${rel}`); l3Missing++; continue; }
  if (importRe.test(src)) ok(`L3 · ${rel}`);
  else { bad(`L3 · ${rel} — KHÔNG import MONEY_LABELS`); l3Missing++; }
}
if (l3Missing === 0) ok(`L3 · toàn bộ ${TOUCHED.length} file touched import MONEY_LABELS`);

// ═══════════════════════════════════════════════════════════════════════════
// §L4 · CHỐNG RENDER `.not` (FIX-2 · lỗ Q83)
// ═══════════════════════════════════════════════════════════════════════════
// k8b `countHitsInSrc` exclude field-registry.ts (hợp lệ cho NOT-column
// documentation). Nhưng bề mặt nào render `MONEY_LABELS.<k>.not` sẽ đưa
// NGUYÊN CHUỖI CẤM ("Nợ chưa trả" · "sẽ phải trả" · …) lên UI qua REF mà
// KHÔNG grep literal nào bắt được. Khoá khi lỗ còn rỗng (bài Q83).
console.log('\n▪ §L4 · CHỐNG RENDER `.not` (Q83 · lỗ ref đưa chuỗi cấm lên UI)');

const NOT_REF_RE = /MONEY_LABELS\.\w+\.not\b/g;
let l4Hits = [];
for (const full of tsxFiles) {
  const rel = relative(ROOT, full).split('\\').join('/');
  if (rel === relREGISTRY) continue; // bảng ở đây khai chính field .not, không cấm.

  const raw = readFileSync(full, 'utf8');
  const src = stripComments(raw);
  const matches = src.match(NOT_REF_RE);
  if (matches && matches.length > 0) {
    l4Hits.push({ file: rel, count: matches.length });
  }
}

// Cũng quét .ts file trong src/ (không chỉ .tsx) — render logic có thể chảy
// qua module .ts trung gian (helper, hook) và vẫn đưa chuỗi lên UI cuối cùng.
function walkTs(dir, files = []) {
  const excludeDirs = new Set(['node_modules', '.next', 'dist', 'build', 'coverage']);
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return files; }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (!excludeDirs.has(e.name)) walkTs(full, files);
      continue;
    }
    if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) files.push(full);
  }
  return files;
}
const tsFiles = walkTs(join(ROOT, 'src'));
for (const full of tsFiles) {
  const rel = relative(ROOT, full).split('\\').join('/');
  if (rel === relREGISTRY) continue;
  const raw = readFileSync(full, 'utf8');
  const src = stripComments(raw);
  const matches = src.match(NOT_REF_RE);
  if (matches && matches.length > 0) {
    l4Hits.push({ file: rel, count: matches.length });
  }
}

if (l4Hits.length === 0) {
  ok(`L4 · 0 render \`.not\` trong src/ ngoài field-registry.ts (${tsxFiles.length + tsFiles.length} file quét · tests/ đã tha)`);
} else {
  bad(`L4 · ${l4Hits.length} file render \`MONEY_LABELS.<k>.not\` — LỖ Q83 mở, chuỗi cấm sẽ lên UI qua ref`);
  for (const v of l4Hits.slice(0, 30)) {
    console.log(`    ✗ ${v.file}  MONEY_LABELS.*.not × ${v.count}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// KẾT
// ═══════════════════════════════════════════════════════════════════════════
console.log(`\n▶ kt-label-registry · pass=${pass} · fail=${fail}`);
if (fail > 0) process.exitCode = 1;
