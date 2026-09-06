// IA/Nt-3-x (2026-08-13) · SOURCE-TRUTH GUARD cho XLSX export hotfix trên
// AdsScannerClient + AffiliateProgramsClient. Đóng Ext parity gap phát hiện
// khi review Nt-4 (Ext dashboard.js:3664 bulkExportXlsx + 2314-2337
// affiliateWriteFiles) — áp luật CẤM BACKLOG 13/08 (memory
// feedback_no_backlog_defer_cook_completely).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts).
//
// Bất biến kiểm 5 nhóm:
//
//   (a) AdsScannerClient · function exportXlsx tồn tại + button "XLSX" +
//       XLSX.write(...) call + import '* as XLSX from xlsx'
//   (a2) AdsScannerClient · filename literal có .xlsx extension
//   (b) AffiliateProgramsClient · helper exportProgramsXlsx tồn tại +
//       gọi 3 lần với 3 platform (rewardful/goaffpro/uppromote) + import XLSX
//       + XLSX.write ≥ 1 hit (pattern "reuse helper 3 lần" — guard spec §15c-x V3.b)
//   (c) 2 file client dùng dep `import * as XLSX from 'xlsx'`
//   (d) Sanity AdsScanner · 3 button CSV/JSON/XLSX đứng liền nhau trong toolbar
//
// Đột biến 2 chiều nghiệm thu (EXECUTOR §0-B luật 18):
//   • SAI: rename exportXlsx → exportXls → ĐỎ (a) · ĐÚNG-VIẾT-KHÁC:
//     rename `const wb = ...` local variable → XANH (không đụng function name)
//   • SAI: xoá `.xlsx` khỏi filename literal → ĐỎ (a2) · ĐÚNG-VIẾT-KHÁC:
//     đổi format string (VD add prefix) giữ `.xlsx` → XANH
//
// Revert đột biến bằng `cp` backup ở scratchpad/backup-nt3-x/ — TUYỆT ĐỐI
// KHÔNG `git checkout --` (feedback_never_git_checkout_uncommitted).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readAdsScannerSurface, readAdsScannerContainer } from './_lib/ads-scanner-source.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const AFF_FILE = join(ROOT, 'src', 'app', '(dash)', 'affiliate-programs', 'AffiliateProgramsClient.tsx');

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

console.log('\n▶ ia/Nt-3-x · XLSX export hotfix (Ext parity) — AdsScanner + Programs');

// K-ADS-SCANNER-UX-EXTRACT CP-2 · monolith split.
// `adsSrc` = aggregate surface (container + _components/* + O7/O10 extracts) so
// grep intent survives JSX-block moves (button labels + toolbar trio now live in
// _components/FilterToolbar.tsx). `adsContainer` = only AdsScannerClient.tsx for
// assertions scoped to hook/handler declarations that stayed in the container.
const adsSrc = stripComments(readAdsScannerSurface());
const adsContainer = stripComments(readAdsScannerContainer());
const affRaw = readFileSync(AFF_FILE, 'utf8');
const affSrc = stripComments(affRaw);

// ── (a) AdsScanner exportXlsx function + button + XLSX.write + import ─────
{
  assert(/function\s+exportXlsx\s*\(/.test(adsContainer) || /const\s+exportXlsx\s*=/.test(adsContainer),
    '(a) AdsScanner exportXlsx function definition (container)');
  // Post-CP-2: the XLSX button lives in _components/FilterToolbar.tsx and receives the
  // handler via the `onExportXlsx` prop; wired from container as `onExportXlsx={exportXlsx}`.
  // Both wire and button live inside the aggregated ads-scanner surface.
  const wireInContainer = /onExportXlsx=\{exportXlsx\}/.test(adsContainer);
  const buttonInSurface = /onClick=\{(?:p\.)?(?:on)?[Ee]xportXlsx\}[^>]*>XLSX</.test(adsSrc);
  assert(wireInContainer && buttonInSurface,
    '(a) AdsScanner XLSX button reachable — container wires `onExportXlsx={exportXlsx}` + toolbar renders `<button ...>XLSX</button>`');
  const writeHits = (adsSrc.match(/XLSX\.write\(/g) || []).length;
  assert(writeHits >= 1, `(a) AdsScanner XLSX.write( call ≥ 1 — got ${writeHits}`);
  assert(/import\s*\*\s*as\s+XLSX\s+from\s+['"]xlsx['"]/.test(adsSrc), '(a) AdsScanner import * as XLSX from xlsx');
  // Control DƯƠNG — chứng phép đo biết kêu
  assert(/getViewData\(view/.test(adsSrc), '(a) control positive: getViewData disable check còn nguyên');
}

// ── (a2) AdsScanner filename có .xlsx extension ─────────────────────────
{
  // Neo trong download call — Blob → downloadBlob(blob, `...xlsx`)
  const xlsxFilenameRe = /`[^`]*\.xlsx`/g;
  const hits = adsSrc.match(xlsxFilenameRe) || [];
  assert(hits.length >= 1, `(a2) AdsScanner .xlsx filename literal ≥ 1 — got ${hits.length}`);
  assert(hits.some((s) => s.includes('luckyads-') || s.includes('ads-scanner-')),
    `(a2) AdsScanner filename prefix expected (luckyads- hoặc ads-scanner-) — got ${JSON.stringify(hits)}`);
}

// ── (b) Programs · helper exportProgramsXlsx + 3 platform call + XLSX ────
{
  assert(/(async\s+)?function\s+exportProgramsXlsx\s*\(/.test(affSrc) ||
         /const\s+exportProgramsXlsx\s*=/.test(affSrc),
    '(b) Programs exportProgramsXlsx helper definition');
  // 3 platform calls — pattern "reuse helper 3 lần" per prompt guard spec
  const platforms = ['rewardful', 'goaffpro', 'uppromote'];
  for (const p of platforms) {
    const re = new RegExp(`exportProgramsXlsx\\(['"]${p}['"]\\)`);
    assert(re.test(affSrc), `(b) Programs exportProgramsXlsx('${p}') call site present`);
  }
  const writeHits = (affSrc.match(/XLSX\.write\(/g) || []).length;
  assert(writeHits >= 1, `(b) Programs XLSX.write( call ≥ 1 (shared helper pattern) — got ${writeHits}`);
  assert(/import\s*\*\s*as\s+XLSX\s+from\s+['"]xlsx['"]/.test(affSrc),
    '(b) Programs import * as XLSX from xlsx');
  // Filename per-platform pattern
  assert(/luckyads-affiliate-\$\{target\}/.test(affSrc),
    '(b) Programs filename template `luckyads-affiliate-${target}-...`');
}

// ── (c) 2 file client dùng dep xlsx trực tiếp ────────────────────────────
{
  assert(/from\s+['"]xlsx['"]/.test(adsSrc), '(c) AdsScanner có import từ xlsx dep');
  assert(/from\s+['"]xlsx['"]/.test(affSrc), '(c) Programs có import từ xlsx dep');
}

// ── (d) Sanity — 3 button CSV/JSON/XLSX đứng liền nhau ────────────────────
{
  // Extract toolbar area: 3 buttons phải xuất hiện trong khoảng ≤400 char
  const trioRe = />CSV<\/button>[\s\S]{0,400}>JSON<\/button>[\s\S]{0,400}>XLSX<\/button>/;
  assert(trioRe.test(adsSrc), '(d) AdsScanner 3 button CSV → JSON → XLSX liền kề trong toolbar');
}

console.log(`\n${fail === 0 ? '✅' : '❌'} ia/Nt-3-x XLSX export hotfix: ${pass} passed · ${fail} failed`);
if (fail > 0) process.exit(1);
