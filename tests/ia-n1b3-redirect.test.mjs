// IA/N1b-3 (2026-08-12) · SOURCE-TRUTH GUARD cho redirect /campaigns/overview
// → /affiliate-offers (3 nhánh, PLAN-IA §3 bảng deep-link).
// KT/K2b (2026-08-14) · V5 rebase: hằng đích /projects → /affiliate-offers (D64).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ
// second-copy-always-drifts). Bất biến kiểm 5 điều (siết chặt hơn K2b · luật T6):
//
//   (a) campaigns/overview/page.tsx là REDIRECT thuần:
//       · import { redirect } from 'next/navigation'
//       · KHÔNG import <OfferCockpitView> (đã tách N1b-2, redirect không render nó)
//       · KHÔNG chứa `<form` (không còn landing hero JSX)
//   (b) 3 nhánh redirect có mặt (regex neo `redirect(...)`):
//       · nhánh 1: redirect('/affiliate-offers')
//       · nhánh 2: redirect(`/affiliate-offers/${...}`) — không `?r=`
//       · nhánh 3: redirect(`/affiliate-offers/${...}?r=${...}`) — có `?r=`
//   (c) 0 self-link '/campaigns/overview' TRONG SRC (sau strip comment)
//       — WHITELIST loại nav-data.ts (rời nav là việc của N2, PLAN §3
//         "Route xử lý"). Control `/dashboard` cùng phép đo > 0 để chứng
//         minh grep biết kêu (luật 26 — grep sai một ký tự thì rỗng).
//   (d) CockpitTab.tsx (tab NHÚNG) chứa `/affiliate-offers/` > 0 — base path đã
//       đổi sang trục nav mới; kèm control `/campaigns/overview` = 0.
//   (e) K2b SIẾT: 0 hit `/projects` trong TOÀN src/ sau strip comment
//       (chống ai đó viết lại legacy path — D64 xoá sạch tên cũ).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều:
//   • SAI: bỏ 1 nhánh redirect (VD nhánh r) → ĐỎ (b) ·
//     ĐÚNG-VIẾT-KHÁC: rename biến `searchParams → sp` giữ đủ 3 nhánh → XANH.
//   • SAI: đưa 1 self-link `'/campaigns/overview'` về file (không phải comment)
//     → ĐỎ (c) · ĐÚNG-VIẾT-KHÁC: đổi tên hàm redirect handler → XANH.
//   • SAI: xoá 1 dòng `href={\`/affiliate-offers/${...}\`}` khỏi tab Cockpit → ĐỎ (d).
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const PAGE = join(SRC, 'app', '(dash)', 'campaigns', 'overview', 'page.tsx');
const COCKPIT_TAB = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CockpitTab.tsx');

// WHITELIST EXEMPT — hit trong file này KHÔNG tính vào guard (c). Lý do:
// nav-data.ts là bề mặt nav (khối N2 xử — PLAN §3 "rời nav"), không phải
// bề mặt cockpit. Nếu N2 chưa cook thì nav vẫn trỏ path cũ (redirect vẫn
// đón), N1b-3 không ép được. Whitelist relpath (POSIX) từ SRC.
const EXEMPT_RELPATH = new Set([
  'components/shell/nav-data.ts',
]);

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

/**
 * Strip line + block + JSX comments để guard match CODE thật, không phải
 * comment (feedback_source_truth_guard_regex_anchors — bắt đột biến thật,
 * không kêu vì mô tả trong docstring). Giữ nguyên vị trí ký tự bằng cách
 * thay bằng space.
 */
function stripComments(src) {
  // block /* ... */
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  // JSX comment {/* ... */}  (trước khi strip JS comment vì có `/*` bên trong)
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  // line // ...  (không nhầm với URL `http://` — chỉ khớp `//` đứng ngay sau
  // ký tự không phải `:` hoặc đầu dòng)
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

/** Walk SRC recursive, trả về mảng absolute paths của .ts/.tsx. */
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
      } else if (ent.isFile() && /\.(ts|tsx)$/.test(ent.name)) {
        files.push(full);
      }
    }
  }
  return files;
}

console.log('\n▶ ia/N1b-3 · legacy cockpit redirect source-truth guard');

// ─── (a) page.tsx là REDIRECT thuần ──────────────────────────────────────
console.log('\n▪ (a) campaigns/overview/page.tsx là redirect (không còn hero JSX)');

const pageSrcRaw = readFileSync(PAGE, 'utf8');
const pageSrc = stripComments(pageSrcRaw);

const REDIRECT_IMPORT_RE = /import\s*\{\s*redirect\s*\}\s*from\s*['"]next\/navigation['"]/;
assert(
  REDIRECT_IMPORT_RE.test(pageSrc),
  'page.tsx import { redirect } từ next/navigation',
);

const OFFERVIEW_IMPORT_RE = /import[\s\S]*?OfferCockpitView[\s\S]*?from/;
assert(
  !OFFERVIEW_IMPORT_RE.test(pageSrc),
  'page.tsx KHÔNG import <OfferCockpitView> (redirect không render component, đã tách N1b-2)',
);

const FORM_TAG_RE = /<form\b/;
assert(
  !FORM_TAG_RE.test(pageSrc),
  'page.tsx KHÔNG chứa <form ...> (landing hero JSX đã biến mất sau redirect)',
);

// ─── (b) 3 nhánh redirect có mặt ────────────────────────────────────────
console.log('\n▪ (b) 3 nhánh redirect có mặt (whitelist regex neo `redirect(...)`)');

// Nhánh 1: redirect('/affiliate-offers') — literal string, không template.
const B1_NO_ID = /redirect\(\s*['"]\/affiliate-offers['"]\s*\)/;
// Nhánh 2: redirect(`/affiliate-offers/${...}`) — template literal 1 interpolation,
// KHÔNG có `?r=` bên trong. Regex chấp nhận tên biến bất kỳ (rename OK).
const B2_ONLY_ID = /redirect\(\s*`\/affiliate-offers\/\$\{[^}]+\}`\s*\)/;
// Nhánh 3: redirect(`/affiliate-offers/${...}?r=${...}`) — template literal có `?r=`.
const B3_WITH_R  = /redirect\(\s*`\/affiliate-offers\/\$\{[^}]+\}\?r=\$\{[^}]+\}`\s*\)/;

assert(B1_NO_ID.test(pageSrc),
  'nhánh 1: redirect(\'/affiliate-offers\') — không có offer id',
);
assert(B2_ONLY_ID.test(pageSrc),
  'nhánh 2: redirect(`/affiliate-offers/${id}`) — có offer id, không ref',
);
assert(B3_WITH_R.test(pageSrc),
  'nhánh 3: redirect(`/affiliate-offers/${id}?r=${r}`) — có offer id + ref (deep-link đã chia sẻ)',
);

// ─── (c) 0 self-link '/campaigns/overview' trong src (loại whitelist) ───
console.log('\n▪ (c) 0 self-link /campaigns/overview trong toàn src sau strip comment');
console.log('     (WHITELIST loại: ' + [...EXEMPT_RELPATH].join(', ') + ' — khối N2 xử)');

const files = walkSrc();
// Sanity: có ít nhất N file (chống ca walk rỗng — control biết kêu).
assert(files.length > 100, `(sanity) walk src tìm được ${files.length} file .ts/.tsx (> 100)`);

let selfLinkHits = 0;
const selfLinkHitLog = [];
let dashboardCtrl = 0;
let legacyProjectsHits = 0;
const legacyProjectsHitLog = [];

for (const abs of files) {
  const rel = relative(SRC, abs).split('\\').join('/');
  const raw = readFileSync(abs, 'utf8');
  const stripped = stripComments(raw);
  // Control: đếm /dashboard trong CÙNG mọi file (sau strip). Không exempt.
  const dashHits = (stripped.match(/\/dashboard/g) ?? []).length;
  dashboardCtrl += dashHits;
  // (e) K2b · quét /projects toàn src (không exempt — sau strip). Không đếm
  // các match `/projects/[...]` nào — LKCRM sau K2b sạch tuyệt đối.
  const projHits = (stripped.match(/\/projects\b/g) ?? []).length;
  if (projHits > 0) {
    legacyProjectsHits += projHits;
    legacyProjectsHitLog.push(`  · ${rel} (${projHits} hit)`);
  }
  if (EXEMPT_RELPATH.has(rel)) continue;
  const hits = stripped.match(/\/campaigns\/overview/g) ?? [];
  if (hits.length > 0) {
    selfLinkHits += hits.length;
    selfLinkHitLog.push(`  · ${rel} (${hits.length} hit)`);
  }
}

assert(
  selfLinkHits === 0,
  `0 self-link '/campaigns/overview' CHẠY trong src (đếm sau strip comment, loại whitelist). Hit: ${selfLinkHits}${selfLinkHitLog.length ? '\n' + selfLinkHitLog.join('\n') : ''}`,
);
assert(
  dashboardCtrl > 0,
  `(control) /dashboard trong cùng phép đo = ${dashboardCtrl} > 0 — grep biết kêu (luật 26)`,
);

// ─── (d) CockpitTab.tsx dùng base path /affiliate-offers/... ────────────
console.log('\n▪ (d) CockpitTab.tsx (tab NHÚNG) dùng base path /affiliate-offers/... — không self-link cũ');

const cockpitTabSrcRaw = readFileSync(COCKPIT_TAB, 'utf8');
const cockpitTabSrc = stripComments(cockpitTabSrcRaw);

const OFFERS_PATH_RE = /\/affiliate-offers\//g;
const cockpitOffersHits = (cockpitTabSrc.match(OFFERS_PATH_RE) ?? []).length;
// Baseline (K2b) = 6 hit trong stripped source (basePath · totalRefHref ·
// buildRefHref · notFoundHref · 2 empty-state Link href). Siết `>= 6` để
// đột biến xoá 1 dòng href kêu; ĐÚNG-VIẾT-KHÁC đổi Link→<a> giữ href sẽ
// KHÔNG đổi số hit.
assert(
  cockpitOffersHits >= 6,
  `CockpitTab.tsx có '/affiliate-offers/' xuất hiện ${cockpitOffersHits} lần (>= 6 baseline K2b) — base path đã đổi (§4.5b · basePath + href tabs)`,
);

// Control ngược: CockpitTab.tsx không còn self-link cockpit cũ ở CODE (comment
// tham chiếu lịch sử OK — đã strip). Đột biến d mẫu 2: đổi Link → <a> vẫn giữ
// `/affiliate-offers/` ⇒ regex trên vẫn XANH.
const LEGACY_COCKPIT_RE = /\/campaigns\/overview/;
assert(
  !LEGACY_COCKPIT_RE.test(cockpitTabSrc),
  'CockpitTab.tsx KHÔNG chứa /campaigns/overview trong CODE (chỉ comment lịch sử — đã strip)',
);

// ─── (e) K2b SIẾT · 0 hit /projects trong toàn src sau strip comment ────
console.log('\n▪ (e) K2b · 0 hit /projects trong toàn src sau strip comment (D64 xoá sạch tên cũ)');

assert(
  legacyProjectsHits === 0,
  `0 hit '/projects' trong toàn src sau strip comment. Hit: ${legacyProjectsHits}${legacyProjectsHitLog.length ? '\n' + legacyProjectsHitLog.join('\n') : ''}`,
);

// ─── SUMMARY ────────────────────────────────────────────────────────────
console.log(`\n▶ ia/N1b-3 · redirect guard: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
