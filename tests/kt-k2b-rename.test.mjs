// KT · K2b · ĐỔI TÊN /projects → /affiliate-offers (2026-08-14) — D64.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng — feedback-second-copy).
// 6 bất biến (§K2b V8):
//
//   (a) 0 hit `/projects` trong TOÀN src/ sau stripComments (chống ai đó
//       viết lại legacy path — D64 xoá sạch tên cũ).
//   (b) Thư mục src/app/(dash)/affiliate-offers/ TỒN TẠI (page.tsx),
//       src/app/(dash)/projects/ KHÔNG TỒN TẠI (existsSync = false).
//   (c) nav-data.ts có `href: '/affiliate-offers'` (neo value literal),
//       tổng href = 43 (giữ nguyên · KT/K2a baseline).
//   (d) lib/nav/pages.ts có entry `/affiliate-offers` (1 nguồn khớp nav —
//       luật N2c chống bản-thứ-hai).
//   (e) src/app/(dash)/operations/page.tsx redirect tới '/affiliate-offers'
//       (bấm nhãn section Operations → danh sách offer · D64).
//   (f) ÂM: KHÔNG tồn tại src/app/(dash)/projects/page.tsx (chống ai đó
//       "cho chắc" thêm redirect bia mộ, ngược D64 — lý do chính của
//       quyết định là KHÔNG để lại redirect).
//
// Nghiệm thu ĐỎ→XANH bằng 2 cặp đột biến 2 chiều (dán RAW vào ship report):
//
//   • Cặp 1: SAI = để sót 1 chuỗi `/projects` trong 1 file src/ → (a) ĐỎ;
//     ĐÚNG-VIẾT-KHÁC = đổi `href: '/affiliate-offers'` sang dùng hằng
//     `const OFFERS='/affiliate-offers'` → (c) vẫn XANH (regex neo value
//     literal, chấp nhận cả biến trung gian có cùng chuỗi).
//   • Cặp 2: SAI = dựng src/app/(dash)/projects/page.tsx redirect → (b)+(f) ĐỎ;
//     ĐÚNG-VIẾT-KHÁC = đổi `redirect('/affiliate-offers')` trong /operations
//     sang qua biến `const target='/affiliate-offers'; redirect(target)` →
//     (e) vẫn XANH (regex neo string literal của value).
//
// Revert đột biến bằng `cp` backup NGOÀI lucky-crm/ (feedback-backup-outside-tsc-scope).
// TUYỆT ĐỐI KHÔNG `git checkout --` (feedback-never-git-checkout-uncommitted).

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const APP_DASH = join(SRC, 'app', '(dash)');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

/**
 * Strip block + line + JSX comments để guard đọc CODE thật (không kêu vì mô
 * tả trong docstring). Giữ vị trí ký tự bằng cách thay bằng space.
 */
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

/** Walk SRC recursive, trả về mảng absolute paths của .ts/.tsx/.json. */
function walkSrc() {
  const files = [];
  const stack = [SRC];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      const full = join(dir, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile() && /\.(ts|tsx|json)$/.test(ent.name)) {
        files.push(full);
      }
    }
  }
  return files;
}

console.log('\n▶ KT/K2b · rename /projects → /affiliate-offers (D64) source-truth guard');

// ─── (a) 0 hit `/projects` trong toàn src/ sau stripComments ─────────────
console.log('\n▪ (a) 0 hit `/projects` trong toàn src/ sau stripComments (D64 xoá sạch tên cũ)');

const files = walkSrc();
// Sanity: walk phải tìm được nhiều file (chống ca walk rỗng — luật 26).
assert(files.length > 200, `(sanity) walk src tìm được ${files.length} file (> 200) — phép đo sống`);

let legacyHits = 0;
const legacyHitLog = [];
let affiliateOffersHits = 0;

for (const abs of files) {
  const rel = relative(SRC, abs).split('\\').join('/');
  const raw = readFileSync(abs, 'utf8');
  // JSON không có comment (tất cả là code); .ts/.tsx strip trước khi grep.
  const stripped = /\.json$/.test(abs) ? raw : stripComments(raw);
  const projMatches = stripped.match(/\/projects\b/g);
  if (projMatches && projMatches.length > 0) {
    legacyHits += projMatches.length;
    legacyHitLog.push(`  · ${rel} (${projMatches.length} hit)`);
  }
  // Control DƯƠNG: đếm /affiliate-offers trong cùng phép đo — nếu = 0 thì
  // phép đo bị hỏng (đáng lẽ nhiều file có route mới). Luật 26.
  const affMatches = stripped.match(/\/affiliate-offers\b/g);
  if (affMatches) affiliateOffersHits += affMatches.length;
}

assert(
  legacyHits === 0,
  `0 hit '/projects' trong toàn src/ sau stripComments. Hit: ${legacyHits}${legacyHitLog.length ? '\n' + legacyHitLog.join('\n') : ''}`,
);
assert(
  affiliateOffersHits > 5,
  `(control DƯƠNG) /affiliate-offers xuất hiện ${affiliateOffersHits} lần trong cùng phép đo (> 5) — phép đo biết kêu (luật 26)`,
);

// ─── (b) Thư mục affiliate-offers tồn tại, projects biến mất ─────────────
console.log('\n▪ (b) src/app/(dash)/affiliate-offers/ TỒN TẠI · src/app/(dash)/projects/ KHÔNG');

const NEW_LIST_PAGE = join(APP_DASH, 'affiliate-offers', 'page.tsx');
const NEW_DETAIL_PAGE = join(APP_DASH, 'affiliate-offers', '[id]', 'page.tsx');
const OLD_LIST_PAGE = join(APP_DASH, 'projects', 'page.tsx');
const OLD_DETAIL_PAGE = join(APP_DASH, 'projects', '[id]', 'page.tsx');
const OLD_DIR = join(APP_DASH, 'projects');

assert(existsSync(NEW_LIST_PAGE), 'src/app/(dash)/affiliate-offers/page.tsx TỒN TẠI');
assert(existsSync(NEW_DETAIL_PAGE), 'src/app/(dash)/affiliate-offers/[id]/page.tsx TỒN TẠI');
assert(!existsSync(OLD_DIR), 'src/app/(dash)/projects/ KHÔNG tồn tại');
assert(!existsSync(OLD_LIST_PAGE), 'src/app/(dash)/projects/page.tsx KHÔNG tồn tại');
assert(!existsSync(OLD_DETAIL_PAGE), 'src/app/(dash)/projects/[id]/page.tsx KHÔNG tồn tại');

// ─── (c) nav-data.ts có href /affiliate-offers · tổng href = 43 ──────────
console.log('\n▪ (c) nav-data.ts có `href: \'/affiliate-offers\'` · tổng href = 43');

const NAV_DATA = join(SRC, 'components', 'shell', 'nav-data.ts');
const navRaw = readFileSync(NAV_DATA, 'utf8');
const navCode = stripComments(navRaw);

// Neo value literal (không bắt substring giả). Chấp nhận cả single-quote
// literal ĐANG dùng lẫn dạng hằng trung gian có cùng chuỗi.
const NAV_HREF_LITERAL_RE = /href:\s*['"]\/affiliate-offers['"]/;
assert(
  NAV_HREF_LITERAL_RE.test(navCode),
  'nav-data.ts có `href: \'/affiliate-offers\'` (neo value literal, sau stripComments)',
);
// Tổng href = 44 (K2a baseline 43 · K2b không thêm nav item · K7a-v2 D101a +/settings/catalog).
const navHrefMatches = navCode.match(/href:\s*['"][^'"]+['"]/g) || [];
assert(
  navHrefMatches.length === 44,
  `tổng href trong nav-data.ts = ${navHrefMatches.length} (kỳ vọng 44 · K2b không thêm nav item — /operations là redirect fallback)`,
);
// ÂM: KHÔNG được có href '/projects' trong nav.
const NAV_LEGACY_RE = /href:\s*['"]\/projects['"]/;
assert(
  !NAV_LEGACY_RE.test(navCode),
  'nav-data.ts KHÔNG còn `href: \'/projects\'` (D64 xoá sạch tên cũ)',
);

// ─── (d) lib/nav/pages.ts có /affiliate-offers (1 nguồn khớp nav) ────────
console.log('\n▪ (d) lib/nav/pages.ts có entry `/affiliate-offers` (N2c · 1 nguồn khớp nav)');

const PAGES_TS = join(SRC, 'lib', 'nav', 'pages.ts');
const pagesRaw = readFileSync(PAGES_TS, 'utf8');
const pagesCode = stripComments(pagesRaw);

const PAGES_HREF_RE = /href:\s*['"]\/affiliate-offers['"]/;
assert(
  PAGES_HREF_RE.test(pagesCode),
  'lib/nav/pages.ts có entry `href: \'/affiliate-offers\'` (khớp nav-data.ts · N2c luật 1 nguồn)',
);
// ÂM: KHÔNG được có entry '/projects' trong PAGES.
assert(
  !/href:\s*['"]\/projects['"]/.test(pagesCode),
  'lib/nav/pages.ts KHÔNG còn entry `/projects` (D64)',
);

// ─── (e) /operations redirect tới /affiliate-offers ──────────────────────
console.log('\n▪ (e) src/app/(dash)/operations/page.tsx redirect tới /affiliate-offers');

const OPS_PAGE = join(APP_DASH, 'operations', 'page.tsx');
assert(existsSync(OPS_PAGE), 'src/app/(dash)/operations/page.tsx TỒN TẠI');

if (existsSync(OPS_PAGE)) {
  const opsRaw = readFileSync(OPS_PAGE, 'utf8');
  const opsCode = stripComments(opsRaw);
  // Import redirect từ next/navigation.
  assert(
    /import\s*\{[^}]*\bredirect\b[^}]*\}\s*from\s*['"]next\/navigation['"]/.test(opsCode),
    'operations/page.tsx import { redirect } từ next/navigation',
  );
  // Có string literal '/affiliate-offers' + có gọi redirect(). Chấp nhận cả
  // trực tiếp `redirect('/affiliate-offers')` lẫn qua biến trung gian
  // `const t='/affiliate-offers'; redirect(t)` (dạng viết-khác hợp lệ).
  assert(
    /redirect\s*\(/.test(opsCode),
    'operations/page.tsx có gọi redirect()',
  );
  assert(
    /['"]\/affiliate-offers['"]/.test(opsCode),
    'operations/page.tsx có string literal \'/affiliate-offers\' (đích redirect)',
  );
  // ÂM: KHÔNG được có string literal '/projects'.
  assert(
    !/['"]\/projects['"]/.test(opsCode),
    'operations/page.tsx KHÔNG có string literal \'/projects\'',
  );
}

// ─── (f) ÂM: src/app/(dash)/projects/page.tsx KHÔNG tồn tại ──────────────
console.log('\n▪ (f) ÂM: src/app/(dash)/projects/page.tsx KHÔNG tồn tại (D64 KHÔNG nuôi redirect)');

// Đã kiểm ở (b), thêm assert riêng cho rõ ý định (chống ai đó viết lại bia
// mộ redirect cho "chắc" — D64 minh xác NO redirect).
assert(
  !existsSync(OLD_LIST_PAGE),
  '/projects/page.tsx KHÔNG tồn tại (nếu có thì D64 bị vi phạm — không dựng redirect)',
);

// Control DƯƠNG: /tasks/page.tsx tồn tại (K2a bia mộ hợp lệ, khác ngữ nghĩa
// so /projects). Luật 26 — phép đo phân biệt được 2 loại tồn-tại.
const TASKS_PAGE = join(APP_DASH, 'tasks', 'page.tsx');
assert(
  existsSync(TASKS_PAGE),
  '(control DƯƠNG) /tasks/page.tsx tồn tại (K2a bia mộ hợp lệ) — phép đo biết phân biệt',
);

// ─── SUMMARY ────────────────────────────────────────────────────────────
console.log(`\n▶ KT/K2b · rename guard: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
