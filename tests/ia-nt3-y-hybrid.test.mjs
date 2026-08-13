// IA/Nt-3-y (2026-08-13) · SOURCE-TRUTH GUARD cho HYBRID export
// (SELECTED-fallback-ALL · Ext parity semantic đóng). Bổ sung Nt-3-x hotfix
// (chỉ đóng feature gap XLSX) — Nt-3-y đóng semantic gap: LKCRM 3 export
// (CSV/JSON/XLSX) đều ALL current view · Ext (dashboard.js:3664-3682
// bulkExport*) filter SELECTED. Jason chốt HYBRID 13/08.
//
// Áp luật CẤM BACKLOG (memory feedback_no_backlog_defer_cook_completely).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts).
//
// Bất biến kiểm 5 nhóm:
//
//   (a) getExportData helper: function definition tồn tại + gọi 3 lần
//       (1 per export function: Csv/Json/Xlsx)
//   (b) 3 export function KHÔNG còn dùng `view === 'ads' ? ads : ...` ternary
//       trực tiếp (đã bê vào getExportData) — chỉ getExportData() ở data source
//   (c) Nhãn dynamic — biến `exportLabelSuffix` định nghĩa + literal `đã chọn`
//       và `tất cả` xuất hiện (label conditional) + render trong JSX
//   (d) Filename suffix `-selected` hoặc `-all` template có mặt trong 3
//       filename template (điều kiện suffix từ `selected.size > 0`)
//   (e) `selected.size` used trong helper + label (control dương phép đo biết kêu)
//
// Đột biến 2 chiều nghiệm thu:
//   • SAI: xoá check `selected.size === 0` (luôn filter selected · fallback biến mất)
//     → ĐỎ (a-check `selected.size === 0` count · runtime empty khi user 0 tick)
//     · ĐÚNG-VIẾT-KHÁC: rename `selected.size === 0` → `selected.size < 1` giữ
//     logic tương đương → XANH
//   • SAI: xoá exportLabelSuffix render (button trở lại static không suffix)
//     → ĐỎ (c) · ĐÚNG-VIẾT-KHÁC: đổi label format `${count} đã chọn` →
//     `${count} items chọn` giữ conditional → XANH (label vẫn dynamic)
//
// Revert đột biến bằng `cp` backup ở scratchpad/backup-nt3-y/ — TUYỆT ĐỐI
// KHÔNG `git checkout --` (feedback_never_git_checkout_uncommitted).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ADS_FILE = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');

function stripComments(src) {
  let out = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/Nt-3-y · HYBRID export SELECTED-fallback-ALL (Ext parity semantic) — AdsScanner');

const adsRaw = readFileSync(ADS_FILE, 'utf8');
const adsSrc = stripComments(adsRaw);

// ── (a) getExportData helper + 3 call sites ─────────────────────────────
{
  assert(/function\s+getExportData\s*\(/.test(adsSrc) || /const\s+getExportData\s*=/.test(adsSrc),
    '(a) getExportData function definition present');
  // §15c-y DoD: `grep -c "getExportData" file` = 4 (1 def + 3 call sites)
  // Regex /getExportData\(\)/g match cả `function getExportData()` def + 3 calls = 4.
  const parenHits = (adsSrc.match(/getExportData\(\)/g) || []).length;
  assert(parenHits === 4, `(a) getExportData() = 4 (1 function def + 3 call sites) — got ${parenHits}`);
  // Đo call site ONLY bằng regex neo `= getExportData()` (assignment) — 3 exports mới có.
  const assignHits = (adsSrc.match(/=\s*getExportData\(\)/g) || []).length;
  assert(assignHits === 3, `(a) = getExportData() assignment = 3 (Csv/Json/Xlsx exports) — got ${assignHits}`);

  // (a-fallback) SEMANTIC guard: helper body PHẢI có fallback check.
  // Extract getExportData body + kiểm `if (selected.size === 0)` (hoặc equivalent < 1)
  // Chống mutation "xoá fallback, luôn filter selected → export empty khi user 0 tick".
  const helperBodyMatch = adsSrc.match(/function\s+getExportData\s*\([^)]*\)[^{]*\{([\s\S]*?)^\s{0,4}\}/m);
  assert(helperBodyMatch !== null, '(a-fallback) getExportData body extractable');
  if (helperBodyMatch) {
    const body = helperBodyMatch[1];
    // Fallback pattern: `if (selected.size === 0) return all` (hoặc size < 1 · size === 0)
    const hasFallbackGate = /selected\.size\s*(?:===\s*0|<\s*1)/.test(body) && /return\s+all/.test(body);
    assert(hasFallbackGate, '(a-fallback) helper body có `if (selected.size === 0/< 1) return all` — fallback ALL khi 0 tick');
  }
}

// ── (b) 3 export function KHÔNG còn dùng ternary view-select trực tiếp ────
{
  // Regex hunt for pattern `view === 'ads' ? ads : view === 'domains' ? domainsAgg : advertisersAgg`
  // Nếu vẫn tồn tại → cook bỏ dở, không migrate về getExportData.
  const legacyTernary = /view\s*===\s*['"]ads['"]\s*\?\s*ads\s*:\s*view\s*===\s*['"]domains['"]\s*\?\s*domainsAgg\s*:\s*advertisersAgg/;
  assert(!legacyTernary.test(adsSrc), '(b) Không còn ternary `view === "ads" ? ads : ...` trong 3 export function');
  // Control DƯƠNG: getViewData helper vẫn được dùng ở đâu đó (getExportData + disabled/exportCount)
  const getViewDataHits = (adsSrc.match(/getViewData\(/g) || []).length;
  assert(getViewDataHits >= 2, `(b) control positive: getViewData( vẫn dùng ≥ 2 nơi (helper + exportCount) — got ${getViewDataHits}`);
}

// ── (c) Nhãn dynamic — biến + literal + render ─────────────────────────
{
  assert(/const\s+exportLabelSuffix\s*=/.test(adsSrc), '(c) exportLabelSuffix variable defined');
  assert(/đã chọn/.test(adsSrc), '(c) literal "đã chọn" present (label khi selected > 0)');
  assert(/tất cả/.test(adsSrc), '(c) literal "tất cả" present (label khi selected = 0)');
  // Rendered near trio: expect ({exportLabelSuffix}) somewhere in JSX before/around buttons
  assert(/\{exportLabelSuffix\}/.test(adsSrc), '(c) {exportLabelSuffix} render trong JSX');
}

// ── (d) Filename suffix `-selected` / `-all` template ────────────────────
{
  // Cả selected và all phải xuất hiện dưới dạng suffix string literal + template
  assert(/['"]selected['"]/.test(adsSrc), '(d) literal "selected" (filename suffix)');
  assert(/['"]all['"]/.test(adsSrc), '(d) literal "all" (filename suffix)');
  // 3 filename template dạng `...-${suffix}...` — ít nhất 3 occurrence
  const suffixTemplateHits = (adsSrc.match(/\$\{suffix\}/g) || []).length;
  assert(suffixTemplateHits >= 3, `(d) \${suffix} template appear in 3 filenames (csv+json+xlsx) — got ${suffixTemplateHits}`);
  // Filename templates còn giữ extension .csv / .json / .xlsx
  assert(/\.csv`/.test(adsSrc), '(d) .csv filename template');
  assert(/\.json`/.test(adsSrc), '(d) .json filename template');
  assert(/\.xlsx`/.test(adsSrc), '(d) .xlsx filename template');
}

// ── (e) selected.size trong helper + label (phép đo biết kêu) ──────────
{
  const sizeHits = (adsSrc.match(/selected\.size/g) || []).length;
  // getExportData helper (1) + exportCount (1) + exportLabelSuffix (1) + 3 filename suffix
  // (Csv/Json/Xlsx `selected.size > 0 ? 'selected' : 'all'`) = ≥ 6 hits.
  // Tối thiểu 4 (helper + count + label + ≥1 suffix) — thoả spec §15c-y DoD "≥ 2".
  assert(sizeHits >= 4, `(e) selected.size used ≥ 4 nơi (helper + count + label + suffix) — got ${sizeHits}`);
  // Control positive: suffix conditional dùng `selected.size > 0`
  assert(/selected\.size\s*>\s*0/.test(adsSrc), '(e) `selected.size > 0` conditional (control positive)');
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ia/Nt-3-y HYBRID export: ${pass} passed · ${fail} failed`);
if (fail > 0) process.exit(1);
