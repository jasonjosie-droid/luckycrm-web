// IA/N2a (2026-08-12) · SOURCE-TRUTH GUARD cho nav.
// K1a-NAV6 (2026-08-29): 7→6 section D302, 45→46 item — cập nhật hằng số.
// Kịch bản behavioral per-role + wire tick per-user chuyển sang tests/kt-k1a-nav-snapshot.test.mjs
// (RULE-3 không dựng bản 2 — hai test chức năng khác nhau, không trùng).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ
// second-copy-always-drifts). Bất biến kiểm 5 điều (EXECUTOR §4a V4):
//
//   (a) 7 key section đúng (whitelist danh sách + đúng THỨ TỰ)
//   (b) 44 item tổng (đếm từ SECTIONS) — K2a (2026-08-14 · D49) +Alerts.
//   (c) mỗi item có icon và tên icon tồn tại trong registry icons.tsx
//   (d) label ASCII in được /^[\x20-\x7E]+$/ (chặn tiếng Việt/emoji — D11)
//   (e) MỌI href trong SECTIONS có page.tsx thật (luật 24 — mốc: 5 dead-link
//       hiện tại đã gỡ; đột biến thêm /tools/currency → ĐỎ; stub N2a cho
//       /help/money (N7) + /expenses (N8 · K5a · D125b rename từ /revenue-expense) tồn tại nên guard qua)
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §4a V4 mẫu):
//   • SAI: đổi 1 key section (finance → money) → ĐỎ (a) ·
//     ĐÚNG-VIẾT-KHÁC: đổi thứ tự 2 item trong 1 section → XANH.
//   • SAI: xoá 1 item (còn 42) → ĐỎ (b) ·
//     ĐÚNG-VIẾT-KHÁC: đổi label English (Users → Team members) → XANH.
//   • SAI: dùng icon không tồn tại (nonexistent) → ĐỎ (c) ·
//     ĐÚNG-VIẾT-KHÁC: thêm icon MỚI vào registry rồi map → XANH.
//   • SAI: thêm href /tools/currency → ĐỎ (e) ·
//     ĐÚNG-VIẾT-KHÁC: rename biến `href` local → XANH.
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const NAV_PATH = join(ROOT, 'src', 'components', 'shell', 'nav-data.ts');
const ICONS_PATH = join(ROOT, 'src', 'components', 'shell', 'icons.tsx');
const APP_DASH = join(ROOT, 'src', 'app', '(dash)');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N2a · nav-v4 source-truth guard');

const nav = readFileSync(NAV_PATH, 'utf8');
const icons = readFileSync(ICONS_PATH, 'utf8');

// Strip block/line comments để guard đọc CODE thật, không kêu vì mô tả trong
// docstring (feedback_source_truth_guard_regex_anchors).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const navCode = stripComments(nav);

// ─── (a) 7 key section đúng + đúng THỨ TỰ ─────────────────────────────────
console.log('\n▪ (a) 7 key section theo THỨ TỰ nav v4');

// K1a-NAV6 (2026-08-29 · D291·D302): 7→6 section, 'ads' XOÁ (gộp Operations),
// rename 'management'→'team', 'system'→'admin', thứ tự mới per BẢNG V0.
const EXPECTED_KEYS = ['overview', 'operations', 'finance', 'tools', 'team', 'admin'];
const keyMatches = [...navCode.matchAll(/key:\s*'([a-z_]+)'/g)].map((m) => m[1]);
assert(
  keyMatches.length === EXPECTED_KEYS.length,
  `SECTIONS có ${EXPECTED_KEYS.length} khai key (đếm được ${keyMatches.length})`,
);
assert(
  JSON.stringify(keyMatches) === JSON.stringify(EXPECTED_KEYS),
  `key theo thứ tự [${EXPECTED_KEYS.join(' · ')}] (thực: [${keyMatches.join(' · ')}])`,
);

// ─── (b) 44 item tổng ─────────────────────────────────────────────────────
console.log('\n▪ (b) 44 item tổng đếm từ SECTIONS (K2a · D49 · +Alerts)');

// Đếm href occurrence trong SECTIONS (mỗi item có 1 href).
const hrefMatches = [...navCode.matchAll(/href:\s*'([^']+)'/g)].map((m) => m[1]);
assert(
  hrefMatches.length === 52,
  `Tổng item = 52 (§HF-NAV-RECON +/reconciliation · K-CAMPAIGN-ESTIMATOR +2 · D468 +/settings/identity-reveal · đếm được ${hrefMatches.length})`,
);
// Đối chứng: KHÔNG có href trùng lặp (luật 22 — mỗi item chỉ ở 1 nơi)
{
  const seen = new Set();
  const dupes = [];
  for (const h of hrefMatches) {
    if (seen.has(h)) dupes.push(h);
    seen.add(h);
  }
  assert(
    dupes.length === 0,
    `KHÔNG href trùng lặp (đếm được ${dupes.length}${dupes.length ? ': ' + dupes.join(' · ') : ''})`,
  );
}

// ─── (c) mỗi item có icon + icon tồn tại registry ─────────────────────────
console.log('\n▪ (c) mỗi item có icon và tên icon tồn tại trong registry');

// Đếm icon occurrence trong SECTIONS (mỗi item có icon: 'xxx').
const iconRefs = [...navCode.matchAll(/icon:\s*'([a-z_0-9]+)'/g)].map((m) => m[1]);
// Số icon ref = 44 (items) + 7 (section rails) = 50
assert(
  iconRefs.length === 52 + 6 /* 52 item + 6 section rail (D468 +identity-reveal) */,
  `Số icon references = 58 (52 item + 6 rail; D468 +identity-reveal · đếm được ${iconRefs.length})`,
);

// Parse tên icon từ IconName union trong icons.tsx
const iconNameUnion = icons.match(/export\s+type\s+IconName\s*=\s*([\s\S]*?);/);
assert(!!iconNameUnion, 'icons.tsx có export type IconName = ...');
const registrySlugs = iconNameUnion
  ? new Set([...iconNameUnion[1].matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]))
  : new Set();

const missingIcons = [];
for (const iconName of iconRefs) {
  if (!registrySlugs.has(iconName)) missingIcons.push(iconName);
}
assert(
  missingIcons.length === 0,
  `MỌI icon trong nav-data.ts có định nghĩa registry (thiếu ${missingIcons.length}${missingIcons.length ? ': ' + [...new Set(missingIcons)].join(' · ') : ''})`,
);

// Đối chứng: registry KHÔNG khai type union rỗng (>= 50 slug)
assert(
  registrySlugs.size >= 50,
  `registry có >= 50 slug (đếm được ${registrySlugs.size})`,
);

// ─── (d) label ASCII in được ──────────────────────────────────────────────
console.log('\n▪ (d) label ASCII in được /^[\\x20-\\x7E]+$/ (D11 English)');

const labelMatches = [...navCode.matchAll(/label:\s*'([^']+)'/g)].map((m) => m[1]);
// nav v4 có 44 item + 7 section = 50 label (K2a · D49 · +Alerts)
assert(
  labelMatches.length === 52 + 6 /* 52 item + 6 section (D468 +identity-reveal) */,
  `Số label = 58 (52 item + 6 section; D468 +identity-reveal · đếm được ${labelMatches.length})`,
);

const ASCII_PRINTABLE = /^[\x20-\x7E]+$/;
const nonAscii = [];
for (const label of labelMatches) {
  if (!ASCII_PRINTABLE.test(label)) nonAscii.push(label);
}
assert(
  nonAscii.length === 0,
  `MỌI label chỉ ASCII in được (vi phạm ${nonAscii.length}${nonAscii.length ? ': ' + nonAscii.join(' · ') : ''})`,
);

// ─── (e) MỌI href có page.tsx thật (luật 24) ──────────────────────────────
console.log('\n▪ (e) MỌI href trong SECTIONS có page.tsx thật (luật 24)');

const missingPages = [];
for (const href of hrefMatches) {
  const trimmed = href.startsWith('/') ? href.slice(1) : href;
  const pageAbs = join(APP_DASH, ...trimmed.split('/'), 'page.tsx');
  if (!existsSync(pageAbs)) missingPages.push(href);
}
assert(
  missingPages.length === 0,
  `MỌI href có page.tsx (thiếu ${missingPages.length}${missingPages.length ? ': ' + missingPages.join(' · ') : ''})`,
);

// Đối chứng: 5 dead-link cũ (§2.1b-a) KHÔNG còn trong SECTIONS
const DEAD_LINKS = [
  '/treasury',
  '/settings/proxy-pool',
  '/settings/storage',
  '/tools/currency',
  '/tools/duns',
];
const stillDead = [];
for (const dead of DEAD_LINKS) {
  if (hrefMatches.includes(dead)) stillDead.push(dead);
}
assert(
  stillDead.length === 0,
  `5 dead-link cũ (§2.1b-a) đã gỡ khỏi SECTIONS (còn ${stillDead.length}${stillDead.length ? ': ' + stillDead.join(' · ') : ''})`,
);
// Đối chứng dương: /dashboard vẫn còn (guard biết kêu — luật 26)
assert(
  hrefMatches.includes('/dashboard'),
  '(sanity) /dashboard còn trong SECTIONS (control cho phép đo (e))',
);

// ─── PHỤ: gate assertion cùng bảng (PLAN-IA §3 GATE NAV) ─────────────────
console.log('\n▪ phụ: gate y nguyên (GATE NAV — CẤM thêm/bớt gate O-20 chưa chốt)');

// leaderOnly = 6 (nâng từ 1 · K1 · 2026-08-14 · D28-REV — nav 6 mục nhạy cảm bậc
// LEADER+). Danh sách 6 mục + đối chứng hierarchy đã có ở tests/kt-k1-rbac-surface;
// đây chỉ giữ tổng số + control /analytics-hub (thành viên đầu tiên từ N2a).
const leaderOnlyMatches = [...navCode.matchAll(/leaderOnly:\s*true/g)];
assert(
  leaderOnlyMatches.length === 8,
  `Số item leaderOnly = 8 (§HF-NAV-RECON · +/treasury/reconciliation · đếm được ${leaderOnlyMatches.length})`,
);
assert(
  /\{\s*href:\s*'\/analytics-hub',[^}]*leaderOnly:\s*true/.test(navCode),
  '/analytics-hub carries leaderOnly (nav v4 GATE NAV — control giữ từ N2a)',
);

// elevatedOnly = 6 (KT K1c · D78 · 14/08 · /audit-log rời sang founderOnly)
// Baseline N2a chốt 7 = 6 cũ + /settings/debug-playbook mới; K1c gỡ /audit-log
// ⇒ còn 6 mục Mastermind-only theo D78.
const elevatedOnlyMatches = [...navCode.matchAll(/elevatedOnly:\s*true/g)];
assert(
  elevatedOnlyMatches.length === 6,
  `Số item elevatedOnly = 6 (K1c gỡ /audit-log · D78 · đếm được ${elevatedOnlyMatches.length})`,
);

// adminOnly = 1 section (system)
const adminOnlyMatches = [...navCode.matchAll(/adminOnly:\s*true/g)];
assert(
  adminOnlyMatches.length === 1,
  `Số section adminOnly = 1 (chỉ system · đếm được ${adminOnlyMatches.length})`,
);

console.log(`\n▶ done · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
