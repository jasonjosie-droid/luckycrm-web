// §UI-DATEPICKER · V6 GUARD · plans/20260814-kien-toan-lkcrm/EXECUTOR_PROMPTS.md dòng 13905
//
// Guard đọc SOURCE THẬT bằng readFileSync (feedback_test_guard_reads_source).
// KHÔNG có DOM harness, KHÔNG có browser — đây là điểm quan trọng cho các
// assertion về va chạm ring V3 (hôm nay) vs outline V5 (focus):
//   máy CHỨNG MINH ĐƯỢC hai property CSS khác nhau (box-shadow vs outline)
//   máy KHÔNG chứng minh được cả hai "thấy được bằng mắt"
//   ⇒ assertion đặt tên trung thực: "khai 2 CSS property khác nhau"
//   ⇒ NỢ mắt người (§SHIP §9.10) không được cào vào guard.
//
// 11 assertion đúng theo prompt V6 §B + 1 assertion trung thực CSS + 8 đột
// biến dán RAW ở CUỐI file (để reviewer chạy tay khi cần chứng minh guard biết
// kêu). RẤT KHÔNG chạy đột biến tự động — worker ĐÃ chạy trước khi commit và
// khai kết quả trong ship report.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function truthy(cond, msg) { if (cond) ok(msg); else bad(msg); }
function eq(actual, expected, msg) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const CWD = process.cwd();
const TF = 'src/components/timeframe/TimeframeControl.tsx';
const DASH = 'src/app/(dash)/dashboard/DashboardV1Client.tsx';
const APILL = 'src/app/(dash)/analytics-hub/_components/TimeframePillShared.tsx';
// K-AOD-α landed 2026-09-13 · TimeframeControl relocated from
// OfferCockpitView cockpit body (legacy) to page.tsx header `.aod-header__tools`
// (spec:45 · D432 all-role visible). K-AOD-β 2026-09-14 confirms: cockpit body
// no longer imports TimeframeControl; the 3rd anchor now sits at page.tsx.
const COCK = 'src/app/(dash)/affiliate-offers/[id]/page.tsx';
const CSS = 'src/app/globals.css';
const PKG = 'package.json';
const WIDGETS_DIR = 'src/app/(dash)/dashboard/widgets';

function read(rel) {
  return readFileSync(join(CWD, rel), 'utf8');
}

function walkFiles(dirRel) {
  const out = [];
  const abs = join(CWD, dirRel);
  if (!existsSync(abs)) return out;
  for (const ent of readdirSync(abs, { withFileTypes: true })) {
    const p = join(abs, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(relative(CWD, p)));
    else out.push(relative(CWD, p));
  }
  return out;
}

// ═══ (1) 0 file nào dưới src/app/**/widgets/ còn tên TimeframeControl ═══
console.log('\n▶ (1) Không còn TimeframeControl.* dưới src/app/**/widgets/');
{
  // widgets/ vẫn tồn tại (còn HeroBigW5, MonthlyPLBarsW8, ... hợp lệ).
  // Chỉ kiểm KHÔNG còn TimeframeControl trong đó.
  const files = walkFiles(WIDGETS_DIR);
  const hits = files.filter((f) => /TimeframeControl/i.test(f));
  eq(hits, [], 'không còn TimeframeControl.* trong widgets/');
}

// ═══ (2) 3 điểm import đều trỏ @/components/timeframe/TimeframeControl ═══
console.log('\n▶ (2) 3 điểm import trỏ nhà mới');
{
  const NEW = "from '@/components/timeframe/TimeframeControl'";
  const OLD1 = "./widgets/TimeframeControl";
  const OLD2 = "@/app/(dash)/dashboard/widgets/TimeframeControl";
  const dash = read(DASH);
  const apill = read(APILL);
  const cock = read(COCK);
  truthy(dash.includes(NEW),   `${DASH} import ${NEW}`);
  truthy(apill.includes(NEW),  `${APILL} import ${NEW}`);
  truthy(cock.includes(NEW),   `${COCK} import ${NEW}`);
  // Đường cũ không tồn tại ở BẤT KỲ điểm nào
  truthy(!dash.includes(OLD1) && !dash.includes(OLD2),  `${DASH} không còn đường cũ`);
  truthy(!apill.includes(OLD2), `${APILL} không còn đường cũ`);
  truthy(!cock.includes(OLD2),  `${COCK} không còn đường cũ`);
}

// ═══ (3) MonthGrid có role="grid" · "row" · "columnheader" · "gridcell" ═══
console.log('\n▶ (3) MonthGrid có 4 vai ARIA grid');
{
  const src = read(TF);
  // Bắt đúng khối MonthGrid để tránh nhầm với các role khác trong file
  const startIdx = src.indexOf('function MonthGrid(');
  truthy(startIdx > 0, 'tìm được function MonthGrid(');
  const monthGridSrc = src.slice(startIdx);
  truthy(/role="grid"/.test(monthGridSrc),         'MonthGrid có role="grid"');
  truthy(/role="row"/.test(monthGridSrc),          'MonthGrid có role="row"');
  truthy(/role="columnheader"/.test(monthGridSrc), 'MonthGrid có role="columnheader"');
  truthy(/role="gridcell"/.test(monthGridSrc),     'MonthGrid có role="gridcell"');
}

// ═══ (4) Ô đệm vẫn là gridcell, không thủng lưới ═══
console.log('\n▶ (4) Ô đệm là gridcell aria-hidden, không phải <div/> trần');
{
  const src = read(TF);
  const monthGridSrc = src.slice(src.indexOf('function MonthGrid('));
  // Tồn tại nhánh d === null trả về <div role="gridcell" aria-hidden="true">
  const paddingCell = /d === null[\s\S]*?<div[^>]*role="gridcell"[^>]*aria-hidden="true"[^>]*\/>/;
  truthy(paddingCell.test(monthGridSrc),
    'ô đệm (d === null) trả <div role="gridcell" aria-hidden="true"/>');
  // KHÔNG còn <div key={i} /> trần (V2 refactor)
  const bareDiv = /d === null[^;{]*return\s*<div\s+key=\{[a-zA-Z]+\}\s*\/>/;
  truthy(!bareDiv.test(monthGridSrc),
    'không còn "<div key={i} />" trần cho ô đệm');
}

// ═══ (5) Cột preset là radiogroup + radio + aria-checked mọi mục ═══
console.log('\n▶ (5) PresetColumn = radiogroup + radio + aria-checked');
{
  const src = read(TF);
  const presetSrc = src.slice(src.indexOf('function PresetColumn('), src.indexOf('function DualMonthCalendar('));
  truthy(/role="radiogroup"/.test(presetSrc),  'PresetColumn có role="radiogroup"');
  truthy(/role="radio"/.test(presetSrc),       'PresetColumn có role="radio"');
  truthy(/aria-checked=\{on\}/.test(presetSrc),
    'PresetColumn có aria-checked={on} — boolean thô, React coerce "true"/"false" (không omit)');
  // Bàn phím phải cài (D178: khai vai mà không cài điều hướng = hứa dối)
  truthy(/onKeyDown=/.test(presetSrc) && /ArrowDown|ArrowRight/.test(presetSrc),
    'PresetColumn cài onKeyDown Arrow (bàn phím APG radiogroup)');
}

// ═══ (6) Hàng nhanh VẪN role="tablist" (hai vùng khác vai có chủ đích) ═══
console.log('\n▶ (6) QuickRow VẪN role="tablist"');
{
  const src = read(TF);
  const quickSrc = src.slice(src.indexOf('function QuickRow('), src.indexOf('// ─── Nút Tuỳ chọn'));
  truthy(/role="tablist"/.test(quickSrc), 'QuickRow có role="tablist"');
  truthy(/role="tab"/.test(quickSrc),     'QuickRow có role="tab"');
  truthy(/aria-selected/.test(quickSrc),  'QuickRow có aria-selected');
  // KHÔNG bị đổi nhầm sang radiogroup
  truthy(!/role="radiogroup"/.test(quickSrc), 'QuickRow KHÔNG có role="radiogroup"');
}

// ═══ (7) Tuần bắt đầu THỨ HAI (D241: giữ vocabulary LKCRM) ═══
console.log('\n▶ (7) Tuần bắt đầu T2 (KHÔNG đổi sang CN)');
{
  const src = read(TF);
  const monthGridSrc = src.slice(src.indexOf('function MonthGrid('));
  truthy(/\['T2','T3','T4','T5','T6','T7','CN'\]/.test(monthGridSrc),
    "MonthGrid liệt kê ['T2','T3','T4','T5','T6','T7','CN']");
  // Guard chống bê: firstDow = (getUTCDay() + 6) % 7 → Monday=0
  truthy(/firstDow\s*=\s*\(first\.getUTCDay\(\)\s*\+\s*6\)\s*%\s*7/.test(monthGridSrc),
    'firstDow = (getUTCDay + 6) % 7  ← Monday=0');
}

// ═══ (8) 0 mã hex mới trong TimeframeControl.tsx và CSS đoạn V5 ═══
console.log('\n▶ (8) 0 mã hex mới trong TF + đoạn CSS V5');
{
  const tfSrc = read(TF);
  const cssSrc = read(CSS);
  const HEX = /#[0-9a-fA-F]{3,8}\b/g;
  const tfHex = tfSrc.match(HEX) || [];
  eq(tfHex, [], 'TimeframeControl.tsx: 0 mã hex');
  // Trong globals.css chỉ kiểm ĐOẠN V5 (từ marker '§UI-DATEPICKER · V5' tới hết)
  const v5Marker = cssSrc.indexOf('§UI-DATEPICKER · V5');
  truthy(v5Marker > 0, 'tìm được marker §UI-DATEPICKER · V5 trong globals.css');
  const v5Chunk = cssSrc.slice(v5Marker);
  const v5Hex = v5Chunk.match(HEX) || [];
  eq(v5Hex, [], 'đoạn V5 trong globals.css: 0 mã hex');
}

// ═══ (9) 0 import thư viện mới — package.json không thêm dep runtime ═══
console.log('\n▶ (9) TF không import thư viện mới');
{
  const tfSrc = read(TF);
  const importLines = tfSrc.split('\n').filter((l) => /^\s*import\s/.test(l));
  // Chỉ chấp: react · next/navigation · @/lib/dashboard/timeframe · @/components/shell/icons
  const ALLOWED = [
    /from ['"]next\/navigation['"]/,
    /from ['"]react['"]/,
    /from ['"]@\/lib\/dashboard\/timeframe['"]/,
    /from ['"]@\/components\/shell\/icons['"]/,
  ];
  const violations = importLines.filter((l) => !ALLOWED.some((rx) => rx.test(l)));
  eq(violations, [], 'TF chỉ import react + next/navigation + @/lib/dashboard/timeframe + @/components/shell/icons');
}

// ═══ (10) Danh sách preset vẫn đúng cũ (D259: cấm thêm) ═══
console.log('\n▶ (10) PANEL_PRESETS giữ 7 preset LKCRM (D259)');
{
  const src = read(TF);
  const EXPECT = ['Today','Y','7D','30D','MTD','PrevMonth','YTD'];
  // Lấy nội dung QUICK
  const quickMatch = src.match(/const QUICK[\s\S]*?=\s*\[([\s\S]*?)\];/);
  truthy(quickMatch, 'tìm được const QUICK = [...]');
  if (quickMatch) {
    const keys = Array.from(quickMatch[1].matchAll(/key:\s*'([^']+)'/g)).map((m) => m[1]);
    eq(keys, EXPECT, 'QUICK chứa đúng 7 preset LKCRM');
  }
  // PANEL_PRESETS = [...QUICK] — cấm thêm mục
  const panelMatch = src.match(/const PANEL_PRESETS[\s\S]*?=\s*\[([\s\S]*?)\];/);
  truthy(panelMatch, 'tìm được const PANEL_PRESETS = [...]');
  if (panelMatch) {
    const body = panelMatch[1].trim();
    // Chấp nhận 2 dạng: `...QUICK,` hoặc `...QUICK`
    truthy(/^\.\.\.QUICK,?$/.test(body),
      'PANEL_PRESETS = [...QUICK] (không thêm mục ngoài QUICK)');
  }
}

// ═══ (11) 0 lần bật Compare — showCompare mặc định + 2 call site false ═══
console.log('\n▶ (11) showCompare mặc định + 2 call site giữ false');
{
  const tfSrc = read(TF);
  // showCompare default: props.showCompare !== false ⇒ mặc định TRUE ở /dashboard,
  // nhưng 2 bề mặt kia truyền showCompare={false} để ẨN Compare (không lời hứa dối).
  truthy(/props\.showCompare\s*!==\s*false/.test(tfSrc),
    'TF: showCompare = props.showCompare !== false (mặc định true, override được)');
  const apill = read(APILL);
  const cock = read(COCK);
  truthy(/showCompare=\{false\}/.test(apill),
    'TimeframePillShared truyền showCompare={false} (giữ ẨN)');
  truthy(/showCompare=\{false\}/.test(cock),
    'OfferCockpitView truyền showCompare={false} (giữ ẨN)');
}

// ═══ (12) 🟥 KHAI TRUNG THỰC · ring V3 vs outline V5 = HAI CSS PROPERTY KHÁC NHAU ═══
console.log('\n▶ (12) V3 ring (box-shadow) ≠ V5 focus (outline) — khai CSS property, KHÔNG khai "thấy cả hai"');
{
  const tfSrc = read(TF);
  const cssSrc = read(CSS);
  // (12a) V3 dấu HÔM NAY dùng ring-* (Tailwind ring = box-shadow)
  truthy(/ring-1\s+ring-inset\s+ring-primary/.test(tfSrc),
    'V3 dấu HÔM NAY = "ring-1 ring-inset ring-primary" (Tailwind ring → box-shadow)');
  // (12b) V5 focus dùng .tf-focus với native `outline:`
  truthy(/\.tf-focus:focus-visible\s*\{[\s\S]*?outline:\s*4px\s+solid\s+var\(--focus-ring\)/.test(cssSrc),
    'V5 .tf-focus:focus-visible dùng NATIVE outline: 4px solid var(--focus-ring)');
  // (12c) Đảm bảo V5 KHÔNG dùng box-shadow trong .tf-focus block (nếu dùng sẽ
  // TRANH property với ring V3). Chỉ đọc THÂN của .tf-focus:focus-visible { ... }
  // để tránh match nhầm chữ "box-shadow" trong comment header.
  const focusBlock = cssSrc.match(/\.tf-focus:focus-visible\s*\{([^}]*)\}/);
  truthy(focusBlock && !/box-shadow/.test(focusBlock[1]),
    'V5 .tf-focus:focus-visible { ... } KHÔNG khai box-shadow (thân block, không tính comment)');
  // (12d) Ô ngày mang aria-current="date" khi cellStr === today (V3 marker)
  truthy(/aria-current=\{isToday\s*\?\s*'date'\s*:\s*undefined\}/.test(tfSrc),
    'V3 ô ngày mang aria-current="date" khi isToday (không omit sai ngày khác)');
  // 🟥 KHAI CUỐI · KHÔNG chứng minh "mắt thấy cả hai" — đó là NỢ liếc mắt
  console.log('  ℹ  Guard này CHỨNG MINH: hai CSS property khác nhau ⇒ không nuốt nhau.');
  console.log('  ℹ  Guard KHÔNG chứng minh: cả hai đều đọc được bằng mắt (nợ §SHIP §9.10).');
}

// ═══ (13) Preset branch KHÔNG còn seed cứng mùng-1-tháng-này ═══
// D269/D241/D259 · nhánh preset phải phân giải khoảng thật của kỳ đang chọn.
// D203: đây là VẾ preset của bất biến hai vế; (17) khoá VẾ 'none' còn lại.
console.log('\n▶ (13) Nhánh preset gọi resolveTimeframe, không còn ternary seed cũ');
{
  const src = read(TF);
  const startIdx = src.indexOf('function PanelBody(');
  const endIdx = src.indexOf('function PresetColumn(');
  truthy(startIdx > 0 && endIdx > startIdx, 'tìm được thân function PanelBody(...)');
  const bodySrc = src.slice(startIdx, endIdx);
  // Ternary cũ: active.kind === 'custom' ? active.from! : ymd(today.y, today.m, 1)
  const oldTernary = /active\.kind\s*===\s*['"]custom['"]\s*\?\s*active\.from!\s*:\s*ymd\(today\.y,\s*today\.m,\s*1\)/;
  truthy(!oldTernary.test(bodySrc),
    'PanelBody: câu ternary cũ (seed mùng-1 khi preset) đã hết');
  // Nhánh preset phải có lời gọi resolveTimeframe trong tầm ngắn
  const presetToResolve = /active\.kind\s*===\s*['"]preset['"][\s\S]{0,600}?resolveTimeframe\s*\(/;
  truthy(presetToResolve.test(bodySrc),
    "PanelBody: nhánh `kind === 'preset'` có gọi resolveTimeframe(");
}

// ═══ (14) resolveTimeframe nhập làm GIÁ TRỊ · đúng 1 câu import cùng module ═══
console.log('\n▶ (14) resolveTimeframe imported as VALUE (không type-only) · 1 câu import');
{
  const src = read(TF);
  const stmts = Array.from(src.matchAll(/import\s+([^\n;]+?)\s+from\s+['"]@\/lib\/dashboard\/timeframe['"]\s*;/g));
  eq(stmts.length, 1, 'đúng 1 câu import từ @/lib/dashboard/timeframe');
  const clause = (stmts[0]?.[1] || '').trim();
  truthy(/\bresolveTimeframe\b/.test(clause),
    `câu import chứa 'resolveTimeframe' (đo được clause: '${clause}')`);
  // Cấm mở bằng `type {` — nếu type-only thì resolveTimeframe biến thành TYPE, gọi runtime sẽ ném
  truthy(!/^type\s*\{/.test(clause),
    'câu import KHÔNG mở bằng "type {" (giá trị, không type-only)');
  // FIX-1 vế 3 · bịt lối lách `import { type resolveTimeframe, ... }` — clause KHÔNG mở bằng
  // "type {" nên assertion trên vẫn xanh, nhưng resolveTimeframe vẫn là type-only. tsc bắt
  // được ca này (lưới hai), guard vẫn phải nói đúng thứ nó kiểm: HÌNH DẠNG câu import.
  truthy(!/\btype\s+resolveTimeframe\b/.test(clause),
    'câu import KHÔNG có "type resolveTimeframe" (specifier type-only nội dòng)');
}

// ═══ (15) Mọi lời gọi resolveTimeframe(…) trong TF đều truyền ĐỦ 2 tham số ═══
// V3 tiêm today để MonthGrid không đọc đồng hồ; ở đây bỏ `now` mặc định là
// mở lại chính lỗ V3 đã đóng — test bơm today cố định nhưng preset lại lệch.
console.log('\n▶ (15) resolveTimeframe(…) luôn có ≥2 tham số (không xài default `now`)');
{
  const src = read(TF);
  const calls = Array.from(src.matchAll(/resolveTimeframe\s*\(([^)]*)\)/g));
  truthy(calls.length >= 1,
    `có ≥1 lời gọi resolveTimeframe( trong file (đo được: ${calls.length})`);
  for (const [full, args] of calls) {
    const parts = args.split(',').map((s) => s.trim()).filter(Boolean);
    truthy(parts.length >= 2,
      `lời gọi ${full.replace(/\s+/g, ' ')} có ≥2 tham số (đo được: ${parts.length})`);
  }
}

// ═══ (16) calAnchor không còn gõ cứng `today.m - 1` ═══
console.log('\n▶ (16) calAnchor suy từ kỳ đang hoạt động, không literal today.m - 1');
{
  const src = read(TF);
  const bodySrc = src.slice(
    src.indexOf('function PanelBody('),
    src.indexOf('function PresetColumn('),
  );
  truthy(!/today\.m\s*-\s*1/.test(bodySrc),
    'PanelBody không còn literal "today.m - 1" (anchor suy từ initTo/kỳ)');
}

// ═══ (17) 'none' branch VẪN seed mùng-1-tháng-này (D241 mặc định · D203) ═══
// (13) khoá VẾ preset · (17) khoá VẾ 'none': hai mệnh đề cho hai vế của cùng
// bất biến "PanelBody seed đúng nghĩa của kỳ đang chọn".
console.log('\n▶ (17) Nhánh kind === "none" VẪN seed mùng-1-tháng-này (D241)');
{
  const src = read(TF);
  const bodySrc = src.slice(
    src.indexOf('function PanelBody('),
    src.indexOf('function PresetColumn('),
  );
  const count = (bodySrc.match(/ymd\(today\.y,\s*today\.m,\s*1\)/g) || []).length;
  eq(count, 1,
    `ymd(today.y, today.m, 1) xuất hiện đúng 1 lần trong PanelBody (nhánh 'none')`);
  // FIX-1 vế 1 · neo VÀO PHÉP GÁN, không vào lời gọi `ymd`.
  // Bản cũ `truthy(/ymd\(today\.y, today\.m, today\.day\)/.test(bodySrc))` khớp CẢ
  // `const todayStr = ymd(...)` (không liên quan 'none') lẫn `initTo = ymd(...)` (đúng
  // vế cần khoá). Xoá vế `to` của 'none' vẫn XANH nhờ todayStr ⇒ mua niềm tin giả
  // (ARCH §8.6). Dùng eq(count, 1) như vế thứ nhất để mutation làm count đổi.
  const initToCount = (bodySrc.match(/initTo\s*=\s*ymd\(today\.y,\s*today\.m,\s*today\.day\)/g) || []).length;
  eq(initToCount, 1,
    `initTo = ymd(today.y, today.m, today.day) xuất hiện đúng 1 lần trong PanelBody (vế 'to' của nhánh 'none')`);
}

// ═══ (18) §DATEPICKER-SEED · 0 mã hex mới ═══
// Song hành với (8); giữ hai khối để đột biến hex chạm được cả hai assertion.
console.log('\n▶ (18) §DATEPICKER-SEED · 0 mã hex mới trong TF');
{
  const tfSrc = read(TF);
  const HEX = /#[0-9a-fA-F]{3,8}\b/g;
  const hex = tfSrc.match(HEX) || [];
  eq(hex, [], 'TimeframeControl.tsx sau §DATEPICKER-SEED: 0 mã hex');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);

/* ═══════════════════════════════════════════════════════════════════════════
 * 🟥 TÁM ĐỘT BIẾN DÁN RAW · CHẠY TAY khi cần chứng minh guard "biết kêu"
 * ═══════════════════════════════════════════════════════════════════════════
 * Đột biến áp bằng Edit hoặc sed rồi chạy `node tests/kt-ui-datepicker.test.mjs`.
 * Kỳ vọng bên phải là dòng assertion CỤ THỂ phải ĐỎ.
 *
 * ⓐ trả một điểm import về đường cũ
 *    Edit src/app/(dash)/analytics-hub/_components/TimeframePillShared.tsx :
 *      @/components/timeframe/TimeframeControl
 *      → @/app/(dash)/dashboard/widgets/TimeframeControl
 *    Kỳ vọng: (2) ĐỎ — "TimeframePillShared.tsx import ..." và "không còn đường cũ"
 *
 * ⓑ bỏ role="gridcell" ở ô ngày
 *    Edit src/components/timeframe/TimeframeControl.tsx :
 *      xoá `role="gridcell"` ở <button> ô ngày (MonthGrid)
 *    Kỳ vọng: (3) ĐỎ — "MonthGrid có role='gridcell'"
 *
 * ⓒ trả ô đệm về <div/> trần
 *    Edit MonthGrid :
 *      `<div key={ci} role="gridcell" aria-hidden="true" className="min-h-[28px]" />`
 *      → `<div key={ci} />`
 *    Kỳ vọng: (4) ĐỎ — ô đệm không còn gridcell, còn "bare div" trần
 *
 * ⓓ đổi tuần sang bắt đầu Chủ Nhật
 *    Edit MonthGrid :
 *      `['T2','T3','T4','T5','T6','T7','CN']` → `['CN','T2','T3','T4','T5','T6','T7']`
 *      hoặc firstDow = first.getUTCDay() (bỏ +6 %7)
 *    Kỳ vọng: (7) ĐỎ — "MonthGrid liệt kê ['T2',...,'CN']"
 *
 * ⓔ thêm một preset vào PANEL_PRESETS
 *    Edit PANEL_PRESETS :
 *      = [...QUICK]  →  = [...QUICK, { key: 'ThisWeek', label: 'Tuần này' }]
 *    Kỳ vọng: (10) ĐỎ — "PANEL_PRESETS = [...QUICK]" (không thêm mục)
 *
 * ⓕ đặt showCompare mặc định true (bỏ 1 call site false)
 *    Edit TimeframePillShared :28 :
 *      showCompare={false}  →  (xoá)
 *    Kỳ vọng: (11) ĐỎ — "TimeframePillShared truyền showCompare={false}"
 *
 * ⓖ thêm một #hex vào TimeframeControl.tsx
 *    Edit bất kỳ dòng :
 *      className="... bg-[#123abc]"
 *    Kỳ vọng: (8) và (18) ĐỎ — "TimeframeControl.tsx: 0 mã hex"
 *
 * ─── §DATEPICKER-SEED · bốn đột biến mới cho (13)(15)(16)(17) ───────────────
 *
 * ⓘ trả seed preset về ymd(today.y, today.m, 1)
 *    Edit PanelBody, nhánh `else if (active.kind === 'preset')` :
 *      thay `initFrom = ymdOfVN(r.fromDate);`
 *      bằng `initFrom = ymd(today.y, today.m, 1);` (và giữ else 'none')
 *    Kỳ vọng: (17) ĐỎ — count = 2 (thay vì 1)
 *    (Biến thể B: khôi phục nguyên câu ternary cũ ⇒ (13) ĐỎ)
 *
 * ⓙ bỏ tham số `now` ở lời gọi resolveTimeframe
 *    Edit PanelBody :
 *      `resolveTimeframe(active.preset!, nowDate)` → `resolveTimeframe(active.preset!)`
 *    Kỳ vọng: (15) ĐỎ — lời gọi < 2 tham số
 *
 * ⓚ gõ lại `today.m - 1` cho calAnchor
 *    Edit PanelBody :
 *      const [calAnchor, setCalAnchor] = useState<{y:number;m:number}>(
 *        { y: today.y, m: today.m - 1 < 0 ? 11 : today.m - 1 });
 *    Kỳ vọng: (16) ĐỎ — literal today.m - 1 xuất hiện lại
 *
 * ⓛ đổi nhánh 'none' sang dùng resolveTimeframe
 *    Edit PanelBody, else branch :
 *      thay hai dòng `initFrom = ymd(today.y, today.m, 1);` + `initTo = …day)`;
 *      bằng `const r = resolveTimeframe('MTD', nowDate); initFrom = ymdOfVN(r.fromDate); initTo = ymdOfVN(r.toDate);`
 *    Kỳ vọng: (17) VẾ 1 ĐỎ — count = 0 · VẾ 2 ĐỎ — initToCount = 0
 *    (Sau FIX-1: hai vế cùng ĐỎ, không còn niềm tin giả từ todayStr.)
 *
 * ─── FIX-1 · đột biến còn thiếu cho (14) (D177: N assertion ⇒ N đột biến) ───
 *
 * ⓝ đổi câu import sang type-only
 *    Edit src/components/timeframe/TimeframeControl.tsx :28 :
 *      import { resolveTimeframe, type TimeframeInput, type TimeframePreset } from '@/lib/dashboard/timeframe';
 *      → import type { resolveTimeframe, TimeframeInput, TimeframePreset } from '@/lib/dashboard/timeframe';
 *    Kỳ vọng: (14) ĐỎ — "câu import KHÔNG mở bằng 'type {'"
 *
 * ⓞ (FIX-1 vế 3 · bịt lối lách type-specifier nội dòng) đổi resolveTimeframe sang type nội dòng
 *    Edit src/components/timeframe/TimeframeControl.tsx :28 :
 *      import { resolveTimeframe, type TimeframeInput, type TimeframePreset } from '@/lib/dashboard/timeframe';
 *      → import { type resolveTimeframe, type TimeframeInput, type TimeframePreset } from '@/lib/dashboard/timeframe';
 *    Kỳ vọng: (14) ĐỎ — 'câu import KHÔNG có "type resolveTimeframe"'
 *    Lưu ý: tsc cũng bắt được (gọi type như giá trị) — assertion đây là LƯỚI HAI về hình dạng.
 *
 * ⓟ (control) bản GỐC sau FIX-1 → toàn bộ 18 KHỐI XANH.
 * ═══════════════════════════════════════════════════════════════════════════ */

process.exit(fail > 0 ? 1 : 0);
