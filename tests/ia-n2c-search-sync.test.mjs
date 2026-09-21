// IA/N2c (2026-08-12) · SOURCE-TRUTH GUARD cho đồng bộ 3 bản sao nav search.
//
// Hướng ĐÃ CHỌN: gom về 1 nguồn (src/lib/nav/pages.ts) — lib/search.ts +
// api/search/route.ts đều import từ đó; settings/page.tsx (shape khác — có
// icon/description/groups) chốt nội dung qua guard đối chứng, không import.
// Lý do: luật mẹ second-copy-always-drifts — sửa song song chỉ chữa triệu
// chứng ngay lúc này, drift sẽ tái phát mỗi lần nav v4 đổi (§4.5j-A đã đo
// 7 chỗ drift giữa 2 bản gõ tay).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ).
// Bất biến kiểm 6 điều (EXECUTOR §4c V4):
//   (a) api/search/route.ts + lib/search.ts KHÔNG khai `const PAGES`, đều
//       import PAGES từ nav/pages
//   (b) PAGES hrefs === nav-data.ts SECTIONS hrefs (set) — khớp nav v4 44 /* K7a-v2 (D101a): +1 /settings/catalog */ item (K2a · D49 +Alerts)
//   (c) MỌI href trong 3 nguồn có page.tsx thật (luật 24); control dương
//       /tools/currency = 0 page.tsx (luật 26 — KHÔNG dùng /anomalies vì
//       route bia mộ vẫn có page.tsx → guard giấy chứng nhận giả)
//   (d) 3 nguồn KHÔNG chứa /anomalies (bia mộ, gỡ ở V2)
//   (e) settings/page.tsx KHÔNG chứa "Nhóm CID/campaign theo project" (N0)
//   (f) src/app/(dash)/anomalies/AnomaliesClient.tsx KHÔNG tồn tại
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §4c V4 mẫu):
//   • (a) SAI: khai lại `const PAGES = [...]` trong api/search/route.ts → ĐỎ (a) ·
//         ĐÚNG-VIẾT-KHÁC: đổi tên import `{ PAGES } → { PAGES as SITEMAP }` → XANH.
//   • (b) SAI: xoá 1 entry pages.ts → set mismatch SECTIONS → ĐỎ (b) ·
//         ĐÚNG-VIẾT-KHÁC: đổi thứ tự entry pages.ts (không đổi tập) → XANH.
//   • (c) SAI: chèn href `/tools/currency` vào pages.ts (0 page.tsx thật —
//         chọn control /tools/currency, KHÔNG /anomalies) → ĐỎ (c) ·
//         ĐÚNG-VIẾT-KHÁC: rename biến `href` local trong pages.ts → XANH.
//   • (d) SAI: chèn `/anomalies` vào 1 trong 3 nguồn → ĐỎ (d) ·
//         ĐÚNG-VIẾT-KHÁC: đổi label entry (nội dung, không phải href) → XANH.
//   • (e) SAI: đổi mô tả /affiliate-offers về "Nhóm CID/campaign theo project" → ĐỎ (e) ·
//         ĐÚNG-VIẾT-KHÁC: đổi mô tả sang "Affiliate Offers — dự án" → XANH.
//   • (f) SAI: touch lại src/app/(dash)/anomalies/AnomaliesClient.tsx (rỗng) → ĐỎ (f) ·
//         ĐÚNG-VIẾT-KHÁC: touch file cùng tên ở path khác (VD scratchpad) → XANH
//         (chứng minh existsSync neo đúng path cụ thể, không loose match tên file).
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const APP_DASH = join(ROOT, 'src', 'app', '(dash)');

const PAGES_PATH        = join(ROOT, 'src', 'lib', 'nav', 'pages.ts');
const LIB_SEARCH_PATH   = join(ROOT, 'src', 'lib', 'search.ts');
const API_SEARCH_PATH   = join(ROOT, 'src', 'app', 'api', 'search', 'route.ts');
const SETTINGS_PATH     = join(ROOT, 'src', 'app', '(dash)', 'settings', 'page.tsx');
const NAV_DATA_PATH     = join(ROOT, 'src', 'components', 'shell', 'nav-data.ts');
const ANOMALIES_CLIENT  = join(ROOT, 'src', 'app', '(dash)', 'anomalies', 'AnomaliesClient.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N2c · nav search sync source-truth guard');

// Strip block/line comments để guard đọc CODE thật, không kêu vì mô tả trong
// docstring (feedback_source_truth_guard_regex_anchors).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const pagesCode    = stripComments(readFileSync(PAGES_PATH, 'utf8'));
const libCode      = stripComments(readFileSync(LIB_SEARCH_PATH, 'utf8'));
const apiCode      = stripComments(readFileSync(API_SEARCH_PATH, 'utf8'));
const settingsCode = stripComments(readFileSync(SETTINGS_PATH, 'utf8'));
const navCode      = stripComments(readFileSync(NAV_DATA_PATH, 'utf8'));

function extractHrefs(code) {
  return [...code.matchAll(/href:\s*'([^']+)'/g)].map((m) => m[1]);
}

// ─── (a) api/search + lib/search KHÔNG khai const PAGES; đều import từ nav/pages ─
console.log('\n▪ (a) api/search + lib/search import PAGES từ nav/pages (KHÔNG khai const)');

// SAI-op: `const PAGES = [` xuất hiện lại trong file api → ĐỎ (đột biến a-ĐỎ).
// Regex neo `const PAGES` — bỏ qua `import { PAGES }` (cú pháp khác).
assert(
  !/const\s+PAGES\s*[:=]/.test(apiCode),
  'api/search/route.ts KHÔNG khai `const PAGES` (bản gõ tay 19 entry đã xoá)',
);
// Đối chứng dương: có `import { PAGES }` từ @/lib/nav/pages (cho phép rename `as X`).
assert(
  /import\s*\{[^}]*\bPAGES\b[^}]*\}\s*from\s*['"]@\/lib\/nav\/pages['"]/.test(apiCode),
  'api/search/route.ts import { PAGES } từ @/lib/nav/pages',
);
// Cùng luật cho lib/search.ts (nguồn thứ 2 phải cùng đường ống — chống drift ngược).
assert(
  !/const\s+PAGES\s*[:=]/.test(libCode),
  'lib/search.ts KHÔNG khai `const PAGES` (bản gõ tay 24 entry đã xoá)',
);
assert(
  /import\s*\{[^}]*\bPAGES\b[^}]*\}\s*from\s*['"]\.\/nav\/pages['"]/.test(libCode),
  'lib/search.ts import { PAGES } từ ./nav/pages',
);

// ─── (b) PAGES hrefs === SECTIONS hrefs (set) — khớp nav v4 44 /* K7a-v2 (D101a): +1 /settings/catalog */ item ────────
console.log('\n▪ (b) PAGES hrefs === SECTIONS hrefs (set — khớp nav v4 44 /* K7a-v2 (D101a): +1 /settings/catalog */ item · K2a +Alerts)');

const pagesHrefs = extractHrefs(pagesCode);
const navHrefs   = extractHrefs(navCode);

assert(
  pagesHrefs.length === 51 /* §HF-NAV-RECON +/reconciliation · K-CAMPAIGN-ESTIMATOR +2 */,
  `PAGES có 51 entry (K-CAMPAIGN-ESTIMATOR +2 bid/revenue · đếm được ${pagesHrefs.length})`,
);
assert(
  navHrefs.length === 51 /* §HF-NAV-RECON +/reconciliation · K-CAMPAIGN-ESTIMATOR +2 */,
  `nav-data.ts SECTIONS có 51 entry (K-CAMPAIGN-ESTIMATOR +2 bid/revenue · đếm được ${navHrefs.length})`,
);
{
  const pagesSet = new Set(pagesHrefs);
  const navSet   = new Set(navHrefs);
  const missingInPages = navHrefs.filter((h) => !pagesSet.has(h));
  const extraInPages   = pagesHrefs.filter((h) => !navSet.has(h));
  assert(
    missingInPages.length === 0,
    `PAGES phủ đủ SECTIONS (thiếu ${missingInPages.length}${missingInPages.length ? ': ' + missingInPages.join(' · ') : ''})`,
  );
  assert(
    extraInPages.length === 0,
    `PAGES KHÔNG có href ngoài SECTIONS (thừa ${extraInPages.length}${extraInPages.length ? ': ' + extraInPages.join(' · ') : ''})`,
  );
  // Đối chứng: PAGES KHÔNG có href trùng lặp (luật 22 — mỗi item 1 nơi)
  const dupes = [];
  const seen = new Set();
  for (const h of pagesHrefs) {
    if (seen.has(h)) dupes.push(h);
    seen.add(h);
  }
  assert(
    dupes.length === 0,
    `PAGES KHÔNG href trùng lặp (đếm được ${dupes.length}${dupes.length ? ': ' + dupes.join(' · ') : ''})`,
  );
}

// ─── (c) MỌI href trong 3 nguồn có page.tsx thật (luật 24) ────────────────
console.log('\n▪ (c) MỌI href trong 3 nguồn có page.tsx thật (luật 24)');

// Nguồn 1: pages.ts (đã gom, nguồn duy nhất cho lib+api).
{
  const missing = [];
  for (const href of pagesHrefs) {
    const trimmed = href.startsWith('/') ? href.slice(1) : href;
    const pageAbs = join(APP_DASH, ...trimmed.split('/'), 'page.tsx');
    if (!existsSync(pageAbs)) missing.push(href);
  }
  assert(
    missing.length === 0,
    `[pages.ts] MỌI href có page.tsx (thiếu ${missing.length}${missing.length ? ': ' + missing.join(' · ') : ''})`,
  );
}

// Nguồn 2: settings/page.tsx — lọc /api/health (JSON endpoint, không phải Next page).
{
  const settingsHrefs = extractHrefs(settingsCode).filter((h) => !h.startsWith('/api/'));
  assert(
    settingsHrefs.length > 0,
    `[settings/page.tsx] extract được ${settingsHrefs.length} href non-api để kiểm`,
  );
  const missing = [];
  for (const href of settingsHrefs) {
    const trimmed = href.startsWith('/') ? href.slice(1) : href;
    const pageAbs = join(APP_DASH, ...trimmed.split('/'), 'page.tsx');
    if (!existsSync(pageAbs)) missing.push(href);
  }
  assert(
    missing.length === 0,
    `[settings/page.tsx] MỌI href non-api có page.tsx (thiếu ${missing.length}${missing.length ? ': ' + missing.join(' · ') : ''})`,
  );
}

// Nguồn 3: api/search/route.ts — đã gom về pages.ts ⇒ href: literal còn lại
// CHỈ được là các item response construction cứng (/employees · /tasks —
// nhánh /alerts nằm trong ternary với template literal ở nhánh còn lại, không
// match regex `href:\s*'X'`). Bất kỳ href khác = PAGES đã bị khai lại → ĐỎ.
// Đột biến "khai lại const PAGES = [...]" trong api → hrefs vượt whitelist →
// ĐỎ (kèm assertion (a) bắt const-declare — hai assertion cùng luật).
{
  // §HF-TOMBSTONE-SWEEP (30/08): api/search/route.ts task item href updated
  // '/tasks' → '/employees/tasks' (tombstone /tasks/page.tsx deleted, direct
  // link to canonical /employees/tasks route). Employees item still '/employees'.
  const RESPONSE_WHITELIST = new Set(['/employees', '/employees/tasks']);
  const apiHrefs = extractHrefs(apiCode);
  const extra = apiHrefs.filter((h) => !RESPONSE_WHITELIST.has(h));
  assert(
    extra.length === 0,
    `[api/search/route.ts] KHÔNG có href: literal ngoài whitelist response {${[...RESPONSE_WHITELIST].join(' · ')}} (thừa ${extra.length}${extra.length ? ': ' + extra.join(' · ') : ''})`,
  );
  // Đối chứng dương: whitelist có mặt (bảo đảm response builder KHÔNG bị xoá
  // nhầm — nếu ai đó gom hết luôn thì assertion này báo ngay).
  const present = apiHrefs.filter((h) => RESPONSE_WHITELIST.has(h));
  assert(
    present.length === RESPONSE_WHITELIST.size,
    `[api/search/route.ts] response builder có đủ ${RESPONSE_WHITELIST.size} href whitelist (đếm được ${present.length})`,
  );
}

// Control cho luật 26: dead-link thật /tools/currency = 0 page.tsx (biết kêu);
// KHÔNG chọn /anomalies vì route bia mộ VẪN có page.tsx → chọn dead-link đó là
// giấy chứng nhận giả — guard sẽ báo XANH kể cả khi ta chèn /anomalies vào nguồn.
{
  const controlDead = join(APP_DASH, 'tools', 'currency', 'page.tsx');
  assert(
    !existsSync(controlDead),
    '(sanity/luật 26) /tools/currency KHÔNG có page.tsx (control âm cho (c) — chọn dead-link thật, KHÔNG /anomalies bia mộ)',
  );
  const controlLive = join(APP_DASH, 'dashboard', 'page.tsx');
  assert(
    existsSync(controlLive),
    '(sanity) /dashboard/page.tsx tồn tại (control dương cho existsSync)',
  );
}

// ─── (d) 3 nguồn KHÔNG chứa /anomalies (bia mộ, gỡ ở V2) ─────────────────
console.log('\n▪ (d) 3 nguồn KHÔNG chứa /anomalies (bia mộ)');

// Neo cú pháp: href literal '/anomalies' — không match /anomalies-x khác.
const ANOM_RE = /href:\s*['"]\/anomalies['"]/;
assert(
  !ANOM_RE.test(pagesCode),
  '[pages.ts] KHÔNG có entry /anomalies',
);
assert(
  !ANOM_RE.test(libCode),
  '[lib/search.ts] KHÔNG có entry /anomalies (bản gõ tay đã xoá)',
);
assert(
  !ANOM_RE.test(apiCode),
  '[api/search/route.ts] KHÔNG có entry /anomalies (bản gõ tay đã xoá)',
);
assert(
  !ANOM_RE.test(settingsCode),
  '[settings/page.tsx] KHÔNG có entry /anomalies',
);
// Đối chứng: /dashboard vẫn còn ở cả 3 nguồn có nav (pages, settings) — guard biết kêu.
assert(
  /href:\s*['"]\/dashboard['"]/.test(pagesCode) && /href:\s*['"]\/dashboard['"]/.test(settingsCode),
  '(sanity) /dashboard còn trong pages.ts + settings/page.tsx (control dương cho (d))',
);

// ─── (e) settings/page.tsx KHÔNG chứa mô tả cũ "Nhóm CID/campaign theo project" ─
console.log('\n▪ (e) settings/page.tsx KHÔNG chứa mô tả cũ "Nhóm CID/campaign theo project" (chết sau N0)');

assert(
  !/Nhóm CID\/campaign theo project/.test(settingsCode),
  'settings/page.tsx KHÔNG chứa "Nhóm CID/campaign theo project" (mô tả đã đổi sau N0)',
);
// Đối chứng dương: entry /affiliate-offers mang label 'Affiliate Offers' cùng dòng —
// không chỉ đơn thuần xoá mô tả cũ mà không thay bằng bản đúng (KT/K2b · D64).
assert(
  /href:\s*'\/affiliate-offers',[^}]*label:\s*'Affiliate Offers'/.test(settingsCode),
  '[settings/page.tsx] entry /affiliate-offers mang label "Affiliate Offers" (khớp nav v4)',
);

// ─── (f) src/app/(dash)/anomalies/AnomaliesClient.tsx KHÔNG tồn tại ──────
console.log('\n▪ (f) AnomaliesClient.tsx KHÔNG tồn tại (dead code N2b đã dọn ở N2c V3.5)');

assert(
  !existsSync(ANOMALIES_CLIENT),
  'src/app/(dash)/anomalies/AnomaliesClient.tsx KHÔNG tồn tại (đã xoá ở N2c V3.5)',
);
// §HF-TOMBSTONE-SWEEP (30/08): anomalies/page.tsx bia mộ ĐÃ XOÁ (Jason phán α).
// Sanity control cũ ("bia mộ VẪN tồn tại") gỡ vì target đã chết. Control mới:
// một file GIỮ (dashboard/page.tsx) tồn tại — chứng minh existsSync biết kêu.
{
  const controlLive = join(APP_DASH, 'dashboard', 'page.tsx');
  assert(
    existsSync(controlLive),
    '(sanity) /dashboard/page.tsx tồn tại (control dương cho existsSync sau khi anomalies bia mộ chết)',
  );
}

console.log(`\n▶ done · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
