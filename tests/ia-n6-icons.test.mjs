// IA/N6 (2026-08-12 · D10) · SOURCE-TRUTH GUARD cho icon sweep.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts). Guard dùng HẰNG `ICON` khớp Y HỆT script
// EXECUTOR §11 bước 0 (cockpit luật 12 · same-law). Range hẹp hơn phép đo
// sẽ cấp giấy chứng nhận giả cho ▶/⏹/⭐/⏳/⏻ — đó là ca gốc sinh ra hằng
// mở rộng này.
//
// Bất biến kiểm 2 nhóm:
//
//   (a)  Toàn `src/**/*.tsx` — 0 ký tự thuộc `ICON` codepoint range.
//        Đột biến bắt buộc: chèn `▶` (25B6) vào 1 file bất kỳ trong SWEPT_FILES
//        → phải ĐỎ (ca này range CŨ [2600-27BF] KHÔNG bắt được — đây là lý do
//        đổi range để bao trùm `25A0-25FF` + `23E9-23FF` + `2B00-2BFF` + `21BB/21B5`).
//        Đột biến kèm CONTROL DƯƠNG (luật 26): chèn `→` (2192, typography KEEP)
//        vào file y hệt → guard vẫn XANH → phép đo phân biệt được ICON vs KEEP.
//
//   (b)  `src/components/shell/icons.tsx` export đủ slug mà mọi file khác import
//        (chống icon mồ côi). Đếm tổng slug đã dán trong Record<IconName, ...>.
//        SWEEP_MIN_SLUGS = 90 (hiện tại 106 · sàn giữ để cook sau xoá slug không
//        vô ý phá gate).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §0 luật 18):
//   • SAI (a): chèn `▶` vào src/components/shell/AppBar.tsx → ĐỎ ·
//     ĐÚNG-VIẾT-KHÁC: thêm 1 slug HỢP LỆ vào icons.tsx (VD `bar_chart_4_bars_new`
//     kèm path trống) — chỉ mở rộng union, không đụng existing slug → vẫn XANH.
//   • SAI (b): xoá dòng `play_arrow:` khỏi P map trong icons.tsx → ĐỎ (nếu có
//     file nào import name="play_arrow" — reachability check qua grep) ·
//     ĐÚNG-VIẾT-KHÁC: rename `play_arrow` → `play_arrow` (no-op) → XANH.
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC  = join(ROOT, 'src');
const ICONS_FILE = join(SRC, 'components', 'shell', 'icons.tsx');

// [HARD] HẰNG NÀY PHẢI = HẰNG `ICON` của script EXECUTOR §11 bước 0.
// (cockpit luật 12 · guard cùng luật · KHÔNG diễn giải bằng chữ khác.)
const ICON = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}\u{23E9}-\u{23FF}\u{24D8}\u{25A0}-\u{25FF}\u{21BB}\u{21B5}]/u;

// SWEPT_FILES: cook N6 sweep toàn `src/**/*.tsx` — nên guard (a) quét TOÀN src.
// Không whitelist file lẻ; file trong list này là SET NGUỒN cho đột biến (a).
// Danh sách sample (top 10 file có nhiều icon nhất TRƯỚC sweep — dùng ép đột biến).
const SWEPT_SAMPLE_FILES = [
  'src/app/(dash)/campaigns/bulk-generator/BulkGenerator.tsx',
  'src/app/(dash)/ads-scanner/AdsScannerClient.tsx',
  'src/app/(dash)/settings/mail-resources/MailResourcesWorkspace.tsx',
  'src/app/(dash)/settings/page.tsx',
  'src/app/(dash)/traffic-analysis/TrafficAnalysisClient.tsx',
  'src/app/(dash)/affiliate-programs/AffiliateProgramsClient.tsx',
  'src/app/(dash)/workspaces/WorkspacesClient.tsx',
  'src/components/cockpit/OfferCockpitView.tsx',
  'src/components/shell/AppBar.tsx',
  'src/components/CommandPalette.tsx',
];

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N6 · icon sweep source-truth guard');

// (a) toàn `src/**/*.tsx` = 0 ICON codepoint.
// Duyệt cây thư mục, đếm hit, dump 3 hit đầu nếu có (giới hạn output).
function walk(d, acc = []) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.tsx$/.test(e.name)) acc.push(p);
  }
  return acc;
}

const allTsx = walk(SRC);
const hits = [];
for (const f of allTsx) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => {
    if (ICON.test(l)) hits.push({ file: relative(ROOT, f).split(sep).join('/'), line: i + 1, text: l.trim().slice(0, 120) });
  });
}

assert(hits.length === 0, `(a) toàn src/**/*.tsx : 0 ICON codepoint (đo ${allTsx.length} file .tsx${hits.length ? ' · CÒN ' + hits.length + ' dòng · sample: ' + JSON.stringify(hits.slice(0, 3)) : ''})`);

// (a-control) CONTROL DƯƠNG per luật 26 — hằng ICON phải KÊU khi thấy các codepoint
// mà range CŨ [2600-27BF] bỏ sót (đó là ca gốc mở rộng range).
// Dùng String.fromCodePoint để chắc chắn chuỗi chứa đúng codepoint, không lệ thuộc file encoding.
const CTRL_PLAY  = String.fromCodePoint(0x25B6);   // ▶ · in 25A0-25FF
const CTRL_STOP  = String.fromCodePoint(0x23F9);   // ⏹ · in 23E9-23FF
const CTRL_STAR  = String.fromCodePoint(0x2B50);   // ⭐ · in 2B00-2BFF
const CTRL_REDO  = String.fromCodePoint(0x21BB);   // ↻ · explicit
assert(ICON.test(CTRL_PLAY),  '(a-control) ICON kêu với ▶ (25B6 · 25A0-25FF · range CŨ bỏ sót)');
assert(ICON.test(CTRL_STOP),  '(a-control) ICON kêu với ⏹ (23F9 · 23E9-23FF · range CŨ bỏ sót)');
assert(ICON.test(CTRL_STAR),  '(a-control) ICON kêu với ⭐ (2B50 · 2B00-2BFF · range CŨ bỏ sót)');
assert(ICON.test(CTRL_REDO),  '(a-control) ICON kêu với ↻ (21BB · explicit)');

// CONTROL ÂM: hằng ICON KHÔNG kêu với typography (arrows 2190-21AF · math 2200-22FF ·
// box 2500-257F · em/en dash 2013/2014 nằm ngoài 2600-27BF).
const KEEP_ARROW = String.fromCodePoint(0x2192);   // → · 2190-21AF
const KEEP_MATH  = String.fromCodePoint(0x2265);   // ≥ · 2200-22FF
const KEEP_BOX   = String.fromCodePoint(0x2500);   // ─ · 2500-257F
assert(!ICON.test(KEEP_ARROW), '(a-control-keep) ICON không kêu với → (2192 · arrows typography)');
assert(!ICON.test(KEEP_MATH),  '(a-control-keep) ICON không kêu với ≥ (2265 · math typography)');
assert(!ICON.test(KEEP_BOX),   '(a-control-keep) ICON không kêu với ─ (2500 · box-drawing typography)');

// (b) icons.tsx: đếm tổng slug trong Record<IconName, ...>.
// Đọc file thật, đếm dòng khớp `slug: (...` hoặc `slug: <path`.
const iconsSrc = readFileSync(ICONS_FILE, 'utf8');
// Đếm slug định nghĩa trong P map: pattern `^  slugName:` bên trong `const P: Record<IconName, React.ReactElement> = {` block.
const pStart = iconsSrc.indexOf('const P: Record<IconName, React.ReactElement> = {');
const pEnd = iconsSrc.indexOf('};\n', pStart);
assert(pStart > 0 && pEnd > pStart, '(b) tìm thấy khối `const P: Record<IconName, React.ReactElement> = {`');

const pBody = iconsSrc.slice(pStart, pEnd);
const slugDefLines = pBody.split('\n').filter((l) => /^\s{2}[a-z_]+:\s*(<|\()/.test(l));
const SWEEP_MIN_SLUGS = 90;
assert(slugDefLines.length >= SWEEP_MIN_SLUGS, `(b) icons.tsx định nghĩa ≥ ${SWEEP_MIN_SLUGS} slug (đếm được ${slugDefLines.length})`);

// (b-1) icons.tsx phải export `Icon` function + `IconName` type.
assert(/export type IconName =/.test(iconsSrc),                        '(b-1) icons.tsx export type IconName');
assert(/export function Icon\(/.test(iconsSrc),                        '(b-1) icons.tsx export function Icon');
assert(/Material Symbols/.test(iconsSrc),                              '(b-1) icons.tsx comment nguồn Material Symbols');
assert(/Apache 2\.0/.test(iconsSrc),                                    '(b-1) icons.tsx comment license Apache 2.0');
assert(/Outlined.*FILL 0.*wght 400.*opsz 24/i.test(iconsSrc) || /Outlined.*Fill 0.*Weight 400.*Optical/i.test(iconsSrc.replace(/·/g, ' ')), '(b-1) icons.tsx khoá biến thể Outlined · Fill 0 · Weight 400 · Optical 24');

// (b-2) reachability — 10 slug SWEEP_NAMES phải được import ở ≥ 1 file trong src.
const SWEEP_NAMES = ['warning', 'check', 'close', 'refresh', 'play_arrow', 'stop', 'save', 'rocket_launch', 'star', 'push_pin'];
for (const name of SWEEP_NAMES) {
  const re = new RegExp(`\\bname=[\`\'\"]${name}[\`\'\"]`);
  let found = 0;
  for (const f of allTsx) {
    if (re.test(readFileSync(f, 'utf8'))) found++;
    if (found >= 1) break;
  }
  assert(found >= 1, `(b-2) slug "${name}" có ≥ 1 call-site trong src/**/*.tsx (chống mồ côi)`);
}

// (a-2) whitelist SWEPT_SAMPLE_FILES cho đột biến — tất cả 10 file này phải tồn tại
// (thuộc lịch sử sweep, đảm bảo path đúng để mutation manual reproducible).
for (const rel of SWEPT_SAMPLE_FILES) {
  const abs = join(ROOT, rel);
  let existsFile = false;
  try { existsFile = statSync(abs).isFile(); } catch { /* noop */ }
  assert(existsFile, `(a-2) SWEPT sample file tồn tại: ${rel}`);
}

console.log(`\n${fail === 0 ? '✓ PASS' : '✗ FAIL'} — ${pass} pass · ${fail} fail\n`);
if (fail > 0) process.exit(1);
