// HF-1 · V7 · GUARD 3 vế (TÊN · NHÃN · HỢP ĐỒNG) + 2 vế phụ (D210 SIDECAR · D207 RÀNG BUỘC).
//
// Đọc source thật bằng readFileSync — CẤM import rồi assert giá trị.
// Baseline `renders.baseline.json` sinh 1 lần bằng script
// `scripts/gen-hf-ads-cost-baseline.mjs`, commit cùng guard (§3.3 luật 1).
//
// 7 đột biến ⓐ-ⓖ được liệt kê trong khuôn "SÀN, không TRẦN" (§0.2 luật 8f):
//   ⓐ TÊN: đảo 1 file về `totalAdsUsd` → §1 ĐỎ
//   ⓑ NHÃN: thêm 1 điểm render field mới ngoài baseline → §2 ĐỎ
//   ⓒ HỢP ĐỒNG: thêm `tax?: number` vào signature computeBudgetFromNetCost → §3 ĐỎ
//   ⓓ XANH-RỖNG: đổi assertion expected → §0 sentinel ĐỎ (runner đã chạy file này)
//   ⓔ bản gốc chạy nguyên → toàn bộ XANH (chính npm test suite)
//   ⓕ D207 RÀNG BUỘC: đổi mẫu số roi1/pnl từ `r.adsSpendAccrualUsd` (accrual)
//                       sang `netCostWorkspaceUsd` (luỹ kế) → §5 ĐỎ
//   ⓖ D210 LỚP BỆNH: thu signature `marginPerClickAccrual.m` từ `MoneyInputs`
//                     về `Pick<MoneyInputs,'spendTotalUsd'|'otherCostUsd'>` → §4 ĐỎ

import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanRenderSites, HF1_FIELDS } from '../scripts/gen-hf-ads-cost-baseline.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('\n▶ HF-1 · guard 3 vế (TÊN · NHÃN · HỢP ĐỒNG) + D210 SIDECAR + D207 RÀNG BUỘC');

// ═══════════════════════════════════════════════════════════════════════════
// §0 · SENTINEL ĐỘT BIẾN ⓓ · chứng minh runner THẬT SỰ chạy file này
// ═══════════════════════════════════════════════════════════════════════════
// Nếu đột biến ⓓ đổi expected 42 → 43 (hoặc bất kỳ giá trị khác), sentinel
// ĐỎ. Nếu runner không chạy file (xanh-rỗng · file không được npm test pick
// up), console 0 dòng ⇒ developer thấy ngay pass=0 fail=0 kết cuộc.
console.log('\n▪ §0 · sentinel · runner execution proof');
eq(42, 42, '(sentinel) file được runner chạy · pass counter > 0');

// ═══════════════════════════════════════════════════════════════════════════
// §1 · VẾ TÊN · grep totalAdsUsd trong src/ = 0
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §1 · VẾ TÊN · grep `totalAdsUsd` trong src/ = 0');

/**
 * Walk src/ recursively, count `totalAdsUsd` matches per file.
 * Skip node_modules, .next, build outputs.
 */
function grepTotalAdsUsd(rootDir) {
  const results = [];
  const excludeDirs = new Set(['node_modules', '.next', 'dist', 'build']);
  function walk(dir) {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); }
    catch { return; }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!excludeDirs.has(e.name)) walk(join(dir, e.name));
        continue;
      }
      // Chỉ scan file text-based
      if (!/\.(tsx?|jsx?|mjs|mts|json|md)$/.test(e.name)) continue;
      const full = join(dir, e.name);
      const src = readFileSync(full, 'utf8');
      const matches = src.match(/\btotalAdsUsd\b/g);
      if (matches && matches.length > 0) {
        results.push({ file: relative(ROOT, full).split('\\').join('/'), count: matches.length });
      }
    }
  }
  walk(rootDir);
  return results;
}

const srcHits = grepTotalAdsUsd(join(ROOT, 'src'));
if (srcHits.length === 0) {
  ok('(1a) grep `totalAdsUsd` trong src/ = 0 file');
} else {
  bad(`(1a) grep \`totalAdsUsd\` trong src/ = ${srcHits.length} file có hit:`);
  for (const h of srcHits) console.log(`    ${h.file} : ${h.count} hit`);
}

// ═══════════════════════════════════════════════════════════════════════════
// §2 · VẾ NHÃN · scan điểm render 4 field D208 so với baseline
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §2 · VẾ NHÃN · scan render sites 4 field vs baseline');

const BASELINE_PATH = join(ROOT, 'tests', 'fixtures', 'hf-ads-cost-renders.baseline.json');
let baseline;
try {
  baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
} catch (e) {
  bad(`(2a) không đọc được baseline ${relative(ROOT, BASELINE_PATH)}: ${e.message}`);
  baseline = { hits: [] };
}

// baseline.fields phải khớp HF1_FIELDS (chống baseline drift tên field)
const baseFields = Array.isArray(baseline.fields) ? [...baseline.fields].sort() : [];
const expectedFields = [...HF1_FIELDS].sort();
assert(
  JSON.stringify(baseFields) === JSON.stringify(expectedFields),
  `(2b) baseline.fields khớp HF1_FIELDS · ${baseFields.join(',')}`,
);

// Scan hiện tại + diff với baseline
const currentHits = scanRenderSites();
const baseKey = (h) => `${h.file}:${h.line}:${h.field}`;
const baseSet = new Set(baseline.hits.map(baseKey));
const currentSet = new Set(currentHits.map(baseKey));

const newInCurrent = [...currentSet].filter((k) => !baseSet.has(k));
const removedFromBase = [...baseSet].filter((k) => !currentSet.has(k));

if (newInCurrent.length === 0) {
  ok('(2c) 0 điểm render MỚI ngoài baseline (vế NHÃN xanh)');
} else {
  bad(`(2c) ${newInCurrent.length} điểm render MỚI ngoài baseline (chưa khai ý đồ):`);
  for (const k of newInCurrent) console.log(`    + ${k}`);
  console.log('    → nếu là render hợp lệ mới, chạy `node scripts/gen-hf-ads-cost-baseline.mjs` để CO baseline');
}

// Baseline CO là hợp lệ (điểm render bị gỡ) — chỉ log, không fail
if (removedFromBase.length > 0) {
  ok(`(2d) baseline CO ${removedFromBase.length} điểm (hợp lệ · §3.3 luật 3):`);
  for (const k of removedFromBase) console.log(`    - ${k}`);
}

// ═══════════════════════════════════════════════════════════════════════════
// §3 · VẾ HỢP ĐỒNG · computeBudgetTerms xoá · computeBudgetFromNetCost không tax/fee/adj
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §3 · VẾ HỢP ĐỒNG · computeBudgetTerms = 0 hit CODE (comment lịch sử OK)');

// Neo CÚ PHÁP, không grep chữ trần — 3 comment lịch sử chứa `computeBudgetTerms`
// là hợp lệ (budget-terms.mjs L3 · 2 test file header). Neo pattern gọi
// hàm hoặc khai báo:
//   ✗ `computeBudgetTerms(` — call site
//   ✗ `function computeBudgetTerms` — declaration
//   ✗ `import.*computeBudgetTerms` — import statement
const callOrDecl = /(?:\bcomputeBudgetTerms\s*\(|\bfunction\s+computeBudgetTerms\b|\bimport\b[^;]*\bcomputeBudgetTerms\b)/;
// Strip comments TRƯỚC khi regex — 3 comment lịch sử chứa `computeBudgetTerms`
// (budget-terms.mjs L3 · header 2 test file · và §3 sentinel-doc trong chính
// file guard này) là HỢP LỆ, không phải code sống. Neo cú pháp = strip //
// và /* */ trước khi apply regex.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

function grepPattern(rootDir, re) {
  const results = [];
  const excludeDirs = new Set(['node_modules', '.next', 'dist', 'build', 'fixtures']);
  function walk(dir) {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); }
    catch { return; }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!excludeDirs.has(e.name)) walk(join(dir, e.name));
        continue;
      }
      if (!/\.(tsx?|jsx?|mjs|mts)$/.test(e.name)) continue;
      const full = join(dir, e.name);
      const rawSrc = readFileSync(full, 'utf8');
      const src = stripComments(rawSrc);
      const lines = src.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (re.test(lines[i])) {
          results.push({ file: relative(ROOT, full).split('\\').join('/'), line: i + 1 });
        }
      }
    }
  }
  walk(rootDir);
  return results;
}

const srcCallHits = grepPattern(join(ROOT, 'src'), callOrDecl);
const testCallHits = grepPattern(join(ROOT, 'tests'), callOrDecl);
if (srcCallHits.length === 0 && testCallHits.length === 0) {
  ok('(3a) computeBudgetTerms · 0 call/decl/import ở src/ và tests/');
} else {
  bad(`(3a) computeBudgetTerms còn call/decl/import: src ${srcCallHits.length} · tests ${testCallHits.length}`);
  for (const h of [...srcCallHits, ...testCallHits]) console.log(`    ${h.file}:${h.line}`);
}

// computeBudgetFromNetCost signature KHÔNG chứa tax|fee|adj
console.log('\n▪ §3b · computeBudgetFromNetCost signature không chứa tax|fee|adj');
const dtsPath = join(ROOT, 'src', 'lib', 'dashboard', 'budget-terms.d.mts');
const dts = readFileSync(dtsPath, 'utf8');
// Bắt block BudgetFromNetCostInput { ... };
const inputMatch = dts.match(/BudgetFromNetCostInput\s*=\s*\{([\s\S]*?)\};/);
assert(inputMatch !== null, '(3b0) tìm thấy type BudgetFromNetCostInput');
const inputBody = inputMatch ? inputMatch[1] : '';
assert(!/\btax\w*\s*[?:]?\s*:/i.test(inputBody), '(3b1) input KHÔNG chứa field tax*');
assert(!/\bfee\w*\s*[?:]?\s*:/i.test(inputBody), '(3b2) input KHÔNG chứa field fee*');
assert(!/\badj\w*\s*[?:]?\s*:/i.test(inputBody), '(3b3) input KHÔNG chứa field adj*');
assert(/\bnetCostWorkspaceUsd\s*:/.test(inputBody), '(3b4) input CHỨA netCostWorkspaceUsd (D208 · D209)');

// ═══════════════════════════════════════════════════════════════════════════
// §4 · VẾ D210 SIDECAR (LỚP BỆNH) · sidecar khai đủ field thân đọc
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §4 · D210 LỚP BỆNH · sidecar formulas.d.mts khai đủ field thân .mjs đọc');

// Lớp bệnh: signature khai `Pick<MoneyInputs, X>` mà thân gọi `netCost(m)` (cần
// 4 field: spend + other + adj + fees) → tsc XANH runtime NaN. Landmine D210.
// Guard neo lớp bệnh: với mỗi export nhận `m: <T>`, kiểm thân .mjs đọc field
// nào qua m — nếu thân đọc `netCost(m)` thì <T> phải là `MoneyInputs` đủ, KHÔNG
// được là `Pick<MoneyInputs, ...>`. Áp cho danh sách export cụ thể được biết
// gọi `netCost(m)` trong thân (đo từ formulas.mjs qua source-read).
const dtsFormulas = readFileSync(join(ROOT, 'src', 'lib', 'cockpit', 'formulas.d.mts'), 'utf8');
const mjsFormulas = readFileSync(join(ROOT, 'src', 'lib', 'cockpit', 'formulas.mjs'), 'utf8');

// Tìm mọi hàm exports trong formulas.mjs gọi `netCost(m)` trong thân
// (không tính chính `netCost` — nó dùng field trực tiếp).
const netCostConsumers = [];
{
  const funcRe = /export\s+function\s+(\w+)\s*\(([^)]*)\)\s*\{([\s\S]*?)\n\}/g;
  let m;
  while ((m = funcRe.exec(mjsFormulas)) !== null) {
    const name = m[1];
    if (name === 'netCost') continue;
    const body = m[3];
    // Thân gọi netCost(m) hoặc netCost(money) hoặc netCost(<ident>)
    if (/\bnetCost\s*\(\s*\w+\s*\)/.test(body)) netCostConsumers.push(name);
  }
}
assert(netCostConsumers.length > 0, `(4a) formulas.mjs có ≥1 hàm gọi netCost(<param>) — đo được: ${netCostConsumers.join(',')}`);

// Với mỗi consumer, kiểm signature trong .d.mts: tham số nhận `m: MoneyInputs`
// (không Pick hẹp) HOẶC nhận `m: Money` full type. Neo: chuỗi `Pick<MoneyInputs`
// KHÔNG được xuất hiện trong signature của consumer.
for (const name of netCostConsumers) {
  // Tìm block signature: `export const <name>: (...)`
  const sigRe = new RegExp(`export\\s+const\\s+${name}\\s*:\\s*\\([\\s\\S]*?\\)\\s*=>`, 'g');
  const sigMatch = sigRe.exec(dtsFormulas);
  if (!sigMatch) {
    // Có thể `deriveMetrics` được khai kiểu khác — bỏ qua nếu không match, bắt riêng
    if (name !== 'deriveMetrics') bad(`(4b) không tìm thấy signature .d.mts cho ${name}`);
    continue;
  }
  const sig = sigMatch[0];
  // Tham số `m` (hoặc money) phải là MoneyInputs đủ, KHÔNG Pick hẹp
  const hasPick = /\bm\s*:\s*Pick<\s*MoneyInputs\b|\bmoney\s*:\s*Pick<\s*MoneyInputs\b/.test(sig);
  const hasFullMoney = /\bm\s*:\s*MoneyInputs\b|\bmoney\s*:\s*MoneyInputs\b/.test(sig);
  if (hasPick) {
    bad(`(4c) ${name} signature dùng Pick<MoneyInputs,…> nhưng thân gọi netCost(<param>) — landmine D210`);
  } else if (hasFullMoney) {
    ok(`(4c) ${name} signature khai MoneyInputs đủ 4 field (đóng landmine D210)`);
  } else {
    bad(`(4c) ${name} signature không tìm thấy MoneyInputs tham số — không đọc được để verify`);
  }
}

// ⓖ landmine sentinel — khai tử alias totalAds cũ (nếu ai hồi sinh, ĐỎ)
assert(
  !/export\s+function\s+totalAds\s*\(/.test(mjsFormulas),
  '(4d) alias `totalAds` KHÔNG hồi sinh trong formulas.mjs (D210 · đóng cùng ⓖ khoá lớp)',
);
assert(
  !/export\s+const\s+totalAds\s*:/.test(dtsFormulas),
  '(4e) alias `totalAds` KHÔNG hồi sinh trong formulas.d.mts (đóng landmine 2-field signature)',
);

// ═══════════════════════════════════════════════════════════════════════════
// §5 · D207 vế ③ ĐÓNG (§HF-2) · roi1/pnl mẫu số nay là netCostPeriodUsd
//      (cùng trục kỳ với cột accrual của commission — không còn chéo hệ γ).
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §5 · §HF-2 · fetch-data.ts roi1/pnl mẫu số = netCostPeriodUsd (D232/D235)');

const dashFetch = readFileSync(join(ROOT, 'src', 'lib', 'dashboard', 'fetch-data.ts'), 'utf8');

// §HF-2 · queryTopProjects V2 build TopProjectRow qua helper `buildRow` — mẫu
// số roi1 = `commAccrual / netCostPeriodUsd`, số trừ pnl = `commAccrual - netCostPeriodUsd`.
// Guard neo BẤT BIẾN HÀNH VI: phải xuất hiện `commAccrual / netCostPeriodUsd`
// và `commAccrual - netCostPeriodUsd` trong queryTopProjects. Sentinel âm:
// không được có `adsSpendAccrualUsd`/`gammaAds` (γ đã khai tử).
assert(
  /commAccrual\s*\/\s*netCostPeriodUsd/.test(dashFetch),
  '(5a) queryTopProjects có biểu thức `commAccrual / netCostPeriodUsd` (D232 mẫu số kỳ)',
);
assert(
  /commAccrual\s*-\s*netCostPeriodUsd/.test(dashFetch),
  '(5b) queryTopProjects có biểu thức `commAccrual - netCostPeriodUsd` (pnl trục kỳ)',
);
// γ khai tử ở queryTopProjects · D207 vế ③ đóng.
assert(
  !/\badsSpendAccrualUsd\b|\bgammaAds\b/.test(
    (dashFetch.match(/async function queryTopProjects[\s\S]+?^}\s*$/m) ?? [''])[0],
  ),
  '(5c) queryTopProjects 0 lần dùng adsSpendAccrualUsd/gammaAds (D207 vế ③ ĐÓNG)',
);
// netCostWorkspaceUsd (luỹ kế) là chéo hệ — vẫn phải KHÔNG có ở queryTopProjects.
assert(
  !/netCostWorkspaceUsd/.test(
    (dashFetch.match(/async function queryTopProjects[\s\S]+?^}\s*$/m) ?? [''])[0],
  ),
  '(5d) queryTopProjects 0 lần dùng netCostWorkspaceUsd (luỹ kế · lệch hệ)',
);

// ═══════════════════════════════════════════════════════════════════════════
// §6 · VẾ γ GATE · fetch-data.ts cache key + totalAdsVisible gate
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §6 · γ gate · buildCacheKey bump c8 + segment ta<0/1> + hasPermission totalAds');

// Cache key phải bump c6→c7 (HF-1) → c8 (§K6-β3-b-2 · D226 · thêm ex gate)
assert(
  /['"]c8['"]/.test(dashFetch),
  '(6a) buildCacheKey CHỨA `c8` (§K6-β3-b-2 bump từ c7 sau khi thêm segment `ex`)',
);
assert(
  !/['"]c6['"]/.test(dashFetch) && !/['"]c7['"]/.test(dashFetch),
  '(6b) buildCacheKey KHÔNG còn `c6`/`c7` (đã bump lên c8)',
);
assert(
  /`ta\$\{ctx\.totalAdsVisible/.test(dashFetch),
  '(6c) cache key có segment `ta<0/1>` từ ctx.totalAdsVisible (chống rò quyền chéo)',
);
assert(
  /hasPermission\(\s*session\s*,\s*['"]totalAds['"]\s*\)/.test(dashFetch),
  '(6d) hasPermission(session, "totalAds") gọi ở buildContext (D207 vế ② điều kiện (b))',
);
// Ctx type có field totalAdsVisible
assert(
  /\btotalAdsVisible\s*:\s*boolean/.test(dashFetch),
  '(6e) Ctx type khai totalAdsVisible: boolean',
);

// ═══════════════════════════════════════════════════════════════════════════
// §7 · §HF-2 ĐÓNG NỢ HF-1 · nhãn ⚠ + tooltip HF-2 PHẢI VẮNG MẶT ở 2 render.
//      Guard flip từ "có mặt" (HF-1 · nợ có hạn) sang "0 hit" (HF-2 · đã đóng).
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §7 · §HF-2 · nhãn "Ads (accrual kỳ)" + tooltip HF-2 = 0 hit ở 2 render');

const w11 = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'dashboard', 'widgets', 'TopProjectsW11.tsx'), 'utf8');
const topProjPage = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'analytics-hub', 'top-projects', 'page.tsx'), 'utf8');

// Cần loại header-comment chỉ MÔ TẢ hai chuỗi đã gỡ khỏi grep — chỉ neo phần
// CODE (không comment). Cách rẻ nhất: strip block/line comments trước khi test.
function stripCommentsForGuard(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')     // block comments
    .replace(/^\s*\/\/.*$/gm, '')         // line comments
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, ''); // JSX comments
}

for (const [file, src] of [['TopProjectsW11.tsx', stripCommentsForGuard(w11)], ['analytics-hub/top-projects/page.tsx', stripCommentsForGuard(topProjPage)]]) {
  assert(
    !/Ads \(accrual kỳ\)/.test(src),
    `(7a·${file}) nhãn "Ads (accrual kỳ)" đã GỠ (D207 vế ③ đóng · §HF-2)`,
  );
  assert(
    !/<Icon\s+name="warning"/.test(src),
    `(7a2·${file}) <Icon name="warning" ...> đã GỠ (nợ có hạn HF-1 đóng)`,
  );
  assert(
    !/Số này chỉ gồm spend, chưa gồm tax\/fee\/adj\. Sẽ khớp sau HF-2\./.test(src),
    `(7b·${file}) tooltip trỏ HF-2 đã GỠ (§HF-2 chính là "sau HF-2" — hết hạn tooltip)`,
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Summary
// ═══════════════════════════════════════════════════════════════════════════
console.log(`\n═══ HF-1 GUARD · ${pass} pass · ${fail} fail ═══\n`);
if (fail > 0) process.exit(1);
