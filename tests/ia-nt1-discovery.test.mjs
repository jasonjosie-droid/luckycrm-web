// IA/Nt-1 (2026-08-13) · SOURCE-TRUTH GUARD cho Discovery Schedule vỏ demo.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — luật mẹ
// second-copy-always-drifts). PLAN §4.5k row (6) chốt data khớp 100% demo
// (9 cột · 3 cadence · info banner), Nt-1 chỉ áp vỏ theme M11 v2 + slug D10.
//
// Bất biến kiểm 5 điều (EXECUTOR §15a V4):
//
//   (a) ScheduleForm.tsx còn ĐÚNG 9 <th> đúng thứ tự
//       Whitelist mảng: Job Key · Label · Cadence · Hour (UTC) ·
//                       Day of Week · Enabled · Last Run · Next Run · Action
//   (b) Cadence <option> đủ 3: Manual · Daily · Weekly (thứ tự)
//   (c) 0 ICON codepoint trong file — nối với hằng ICON của N6 (cùng
//       range [1F000-1FAFF · 2600-27BF · FE0F · 2B00-2BFF · 23E9-23FF ·
//       24D8 · 25A0-25FF · 21BB · 21B5]); control DƯƠNG (▶⏹⭐↻ kêu) +
//       control ÂM (→≥─ không kêu) chứng minh phép đo phân biệt được.
//   (d) H1 dùng <Icon name="schedule" ...> — canonical slug D10 (DEMO_NOTES
//       §1 dòng 120 · "Tool body · Discovery Schedule section | schedule (clock)").
//       KHÔNG chấp `access_time` (glyph giống, sai convention).
//   (e) Nút Trigger crawler dùng <Icon name="rocket_launch" ...> — D10.
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §15a V4 mẫu):
//   • SAI: xoá 1 <th> (VD "Day of Week") → ĐỎ (a) ·
//     ĐÚNG-VIẾT-KHÁC: rename `Job Key` → `JobKey` (giữ đủ 9 label) → ĐỎ (a)
//     [whitelist neo literal — rename cũng bắt được];
//     phương án ĐÚNG-KHÁC-XANH: giữ label, chèn class mới vào <th> → XANH.
//   • SAI: thêm 1 emoji ✓ (2713) vào file → ĐỎ (c) ·
//     ĐÚNG-VIẾT-KHÁC: thêm 1 <Icon name="check" size={12} /> mới vào 1 dòng
//     → XANH (Icon component không phải codepoint).
//
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const FORM_FILE = join(ROOT, 'src', 'app', '(dash)', 'settings', 'discovery-schedule', 'ScheduleForm.tsx');
const PAGE_FILE = join(ROOT, 'src', 'app', '(dash)', 'settings', 'discovery-schedule', 'page.tsx');

// [HARD] HẰNG NÀY PHẢI = HẰNG `ICON` của tests/ia-n6-icons.test.mjs (cockpit
// luật 12 · guard cùng luật). Range mở rộng chốt N6 12/08.
const ICON = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}\u{23E9}-\u{23FF}\u{24D8}\u{25A0}-\u{25FF}\u{21BB}\u{21B5}]/u;

// Strip comment (line + block + JSX) để guard đọc CODE thật, không kêu vì
// mô tả trong docstring (feedback_source_truth_guard_regex_anchors).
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

console.log('\n▶ ia/Nt-1 · Discovery Schedule vỏ demo source-truth guard');

const formSrc = readFileSync(FORM_FILE, 'utf8');
const formCode = stripComments(formSrc);

// ─── (a) 9 <th> đúng thứ tự ───────────────────────────────────────────────
console.log('\n▪ (a) ScheduleForm.tsx còn 9 <th> đúng thứ tự');

const TH_EXPECTED = [
  'Job Key', 'Label', 'Cadence', 'Hour (UTC)', 'Day of Week',
  'Enabled', 'Last Run', 'Next Run', 'Action',
];
// Regex neo `<th ...>TEXT</th>` — chấp cả có attribute lẫn không.
const thHits = [...formCode.matchAll(/<th[^>]*>([^<]+)<\/th>/g)].map((m) => m[1].trim());
assert(thHits.length === TH_EXPECTED.length,
  `(a) đếm được ${thHits.length} <th> · kỳ vọng ${TH_EXPECTED.length}`);
for (let i = 0; i < TH_EXPECTED.length; i++) {
  assert(thHits[i] === TH_EXPECTED[i],
    `(a) <th>[${i}] = "${TH_EXPECTED[i]}" (thấy "${thHits[i] ?? '(thiếu)'}")`);
}

// ─── (b) Cadence <option> đủ 3 giá trị đúng thứ tự ────────────────────────
console.log('\n▪ (b) Cadence <option> Manual · Daily · Weekly');

const CADENCE_EXPECTED = ['Manual', 'Daily', 'Weekly'];
const CADENCE_VALUES = ['manual', 'daily', 'weekly'];
// Regex neo `<option value="X">Y</option>` — chỉ block Cadence có literal Manual/Daily/Weekly.
const opts = [...formCode.matchAll(/<option\s+value=["']([a-z]+)["'][^>]*>([A-Z][a-z]+)<\/option>/g)];
assert(opts.length === CADENCE_EXPECTED.length,
  `(b) đếm được ${opts.length} <option> Cadence · kỳ vọng 3`);
for (let i = 0; i < CADENCE_EXPECTED.length; i++) {
  const [, v, l] = opts[i] ?? [];
  assert(v === CADENCE_VALUES[i] && l === CADENCE_EXPECTED[i],
    `(b) <option>[${i}] value="${CADENCE_VALUES[i]}" label="${CADENCE_EXPECTED[i]}" (thấy value="${v ?? '?'}" label="${l ?? '?'}")`);
}

// ─── (c) 0 ICON codepoint · nối với N6 ─────────────────────────────────────
console.log('\n▪ (c) ICON codepoint = 0 trong ScheduleForm.tsx + page.tsx (nối N6)');

const pageSrc = readFileSync(PAGE_FILE, 'utf8');
const iconHits = [];
for (const [path, src] of [[FORM_FILE, formSrc], [PAGE_FILE, pageSrc]]) {
  src.split('\n').forEach((l, i) => {
    if (ICON.test(l)) iconHits.push({ path: path.split(/[\\/]/).slice(-2).join('/'), line: i + 1, text: l.trim().slice(0, 80) });
  });
}
assert(iconHits.length === 0,
  `(c) 0 ICON codepoint (thấy ${iconHits.length}${iconHits.length ? ' · sample: ' + JSON.stringify(iconHits.slice(0, 3)) : ''})`);

// (c-control DƯƠNG) — ICON phải KÊU với 4 codepoint mà N6 mở range để bắt.
const CTRL_PLAY = String.fromCodePoint(0x25B6);  // ▶
const CTRL_STOP = String.fromCodePoint(0x23F9);  // ⏹
const CTRL_STAR = String.fromCodePoint(0x2B50);  // ⭐
const CTRL_REDO = String.fromCodePoint(0x21BB);  // ↻
assert(ICON.test(CTRL_PLAY), '(c-control) ICON kêu với ▶ (25B6)');
assert(ICON.test(CTRL_STOP), '(c-control) ICON kêu với ⏹ (23F9)');
assert(ICON.test(CTRL_STAR), '(c-control) ICON kêu với ⭐ (2B50)');
assert(ICON.test(CTRL_REDO), '(c-control) ICON kêu với ↻ (21BB)');

// (c-control ÂM) — ICON KHÔNG kêu với typography KEEP range.
const KEEP_ARROW = String.fromCodePoint(0x2192);  // →
const KEEP_MATH  = String.fromCodePoint(0x2265);  // ≥
const KEEP_BOX   = String.fromCodePoint(0x2500);  // ─
assert(!ICON.test(KEEP_ARROW), '(c-control-keep) ICON không kêu với → (2192)');
assert(!ICON.test(KEEP_MATH),  '(c-control-keep) ICON không kêu với ≥ (2265)');
assert(!ICON.test(KEEP_BOX),   '(c-control-keep) ICON không kêu với ─ (2500)');

// ─── (d) H1 dùng Icon slug 'schedule' (D10 canonical) ─────────────────────
console.log('\n▪ (d) H1 <Icon name="schedule" ...> · D10 canonical');

// Neo `<h1 ...>...<Icon name="schedule" ...>...Job Schedule` trong 1 vùng gần.
// Không chấp `access_time` (glyph giống, sai convention DEMO_NOTES §1 dòng 120).
const h1Block = formCode.match(/<h1[^>]*>[\s\S]{0,200}?<\/h1>/);
assert(h1Block !== null, '(d) tìm được block <h1>...</h1>');
if (h1Block) {
  const h = h1Block[0];
  assert(/<Icon\s+name=["']schedule["']/.test(h),
    '(d) H1 chứa <Icon name="schedule" ...> (không phải access_time hay slug khác)');
  assert(/Job Schedule/.test(h),
    '(d) H1 chứa text "Job Schedule"');
  assert(!/name=["']access_time["']/.test(h),
    '(d) H1 KHÔNG dùng slug "access_time" (drift D10)');
}

// ─── (e) Nút Trigger dùng Icon 'rocket_launch' + handler thật ─────────────
console.log('\n▪ (e) Trigger crawler <Icon name="rocket_launch" ...> + handler thật');

// Neo `onClick={() => trigger(j.jobKey)}` giữ handler thật, không mock.
assert(/onClick=\{\s*\(\)\s*=>\s*trigger\(j\.jobKey\)\s*\}/.test(formCode),
  '(e) handler onClick trigger(j.jobKey) giữ nguyên (không rewrite)');
// Neo `<Icon name="rocket_launch"` trong block có "Trigger" text.
const triggerBlock = formCode.match(/onClick=\{\s*\(\)\s*=>\s*trigger[\s\S]{0,300}?Trigger/);
assert(triggerBlock !== null, '(e) tìm được block nút Trigger crawler');
if (triggerBlock) {
  assert(/<Icon\s+name=["']rocket_launch["']/.test(triggerBlock[0]),
    '(e) nút Trigger chứa <Icon name="rocket_launch" ...>');
}

// Đảm bảo phân nhánh kind === 'crawler' còn nguyên (không rewrite spec).
assert(/j\.kind\s*===\s*['"]crawler['"]/.test(formCode),
  '(e) rẽ nhánh j.kind === \'crawler\' còn nguyên');
assert(/system job/.test(formCode),
  '(e) nhánh non-crawler render text "system job"');

console.log(`\n✅ ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
