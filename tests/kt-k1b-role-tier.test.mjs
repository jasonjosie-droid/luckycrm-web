// K1b · BẬC FOUNDER + CÔNG CỤ GÁC 2 LỚP (2026-08-14) — source-truth guard 5 nhóm.
//
// Bối cảnh: baseline K2b `6b82644` gộp FOUNDER với LEADER (isAdmin=isLeaderOrAbove),
// nên LEADER thấy 6 mục quản trị nhạy cảm (Users/Workspaces/API Keys/Webhooks/
// Security/Crawler Tokens). Công cụ gated cũng chỉ gác 1 lớp (workspace grant).
// K1b (D45+D67+D71+D73) dựng bậc FOUNDER thật + gác 2 lớp: (a) nhóm THẮNG · (b)
// role ≥ FOUNDER trong phạm vi nhóm đã cấp.
//
// Bất biến kiểm 5 nhóm:
//   (a) NavItem type có `founderOnly?: boolean` · visibleSectionsForRole có nhánh
//       lọc `it.founderOnly && !isFounderOrAbove` đặt TRƯỚC nhánh leaderOnly
//   (b) Đúng 6 mục founderOnly, khớp danh sách chốt (set-equality, không neo thứ tự)
//   (c) GATED_FEATURES = 6 key · /settings/discovery-schedule nằm trong GATED_HREFS
//   (d) visibleSectionsForRole gát CẢ 2 LỚP cho gated (branch granted + branch role)
//       · ÂM: không dùng showMoney (chống mượn vai — [[feedback_role_borrowing_antipattern]])
//   (e) ÂM · chống hồi quy D27: section System vẫn adminOnly · isAdmin vẫn LEADER-
//       trở-lên (nếu siết nhầm sang isElevated thì ĐỎ)
//
// stripComments TRƯỚC khi regex — header nav-data.ts KT K1b nhắc chữ
// `founderOnly`/`isFounderOrAbove`/`showMoney` trong đoạn giải thích; nếu không
// strip guard tự bắn tay.
//
// Nghiệm thu ĐỎ→XANH bằng ≥2 cặp đột biến 2 chiều — dán RAW ĐỎ + XANH trong ship
// report. Revert bằng `cp` từ scratchpad NGOÀI lucky-crm/ — CẤM `git checkout --`.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const NAV_PATH      = join(ROOT, 'src/components/shell/nav-data.ts');
const FEATURES_PATH = join(ROOT, 'src/lib/features.ts');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K1b · BẬC FOUNDER + CÔNG CỤ GÁC 2 LỚP guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const navCode      = stripComments(readFileSync(NAV_PATH, 'utf8'));
const featuresCode = stripComments(readFileSync(FEATURES_PATH, 'utf8'));

// ─── (a) NavItem type + thứ tự nhánh lọc ─────────────────────────────────────
console.log('\n▪ (a) NavItem type có founderOnly · nhánh lọc đặt TRƯỚC leaderOnly');

// (a1) NavItem type declaration chứa founderOnly?: boolean
const navItemTypeMatch = navCode.match(/export\s+type\s+NavItem\s*=\s*\{[^}]*\}/);
assert(
  !!navItemTypeMatch && /\bfounderOnly\?\s*:\s*boolean\b/.test(navItemTypeMatch[0]),
  'NavItem type có field `founderOnly?: boolean`',
);

// (a2) visibleSectionsForRole có nhánh lọc founderOnly. Regex chấp nhận cả dạng
// phẳng `if (a && !b) return false;` LẪN dạng nested `if (a) { if (!b) return
// false; }` — hai cách viết đều hợp lệ ngữ nghĩa (feedback_source_truth_guard_
// regex_anchors: neo cú pháp, không neo phong cách).
const founderBranchRe = /if\s*\([^)]*it\.founderOnly[\s\S]{0,120}?!\s*isFounderOrAbove[\s\S]{0,60}?return\s+false\s*;/;
const leaderBranchRe  = /if\s*\([^)]*it\.leaderOnly[\s\S]{0,120}?!\s*isLeaderOrAbove[\s\S]{0,60}?return\s+false\s*;/;
const founderIdx = navCode.search(founderBranchRe);
const leaderIdx  = navCode.search(leaderBranchRe);
assert(founderIdx >= 0, 'visibleSectionsForRole có nhánh lọc `it.founderOnly` kèm `!isFounderOrAbove` ⇒ return false');
assert(leaderIdx  >= 0, 'visibleSectionsForRole có nhánh lọc `it.leaderOnly` kèm `!isLeaderOrAbove` ⇒ return false (giữ nguyên)');
assert(
  founderIdx >= 0 && leaderIdx >= 0 && founderIdx < leaderIdx,
  'nhánh founderOnly đặt TRƯỚC nhánh leaderOnly (bậc cao lọc trước — neo index trong chuỗi nguồn)',
);

// ─── (b) founderOnly danh sách · siết theo K1c ───────────────────────────────
// K1c (2026-08-14 · D78): /audit-log chuyển sang founderOnly ⇒ danh sách +1 =
// 7 href (T6: sửa test cũ theo hướng SIẾT CHẶT — bổ sung /audit-log vào set
// chốt, cùng cập nhật count 6→7).
console.log('\n▪ (b) 7 mục founderOnly · khớp đúng danh sách 7 href (K1b 6 + K1c +/audit-log)');

// Regex duyệt object 1 dòng (nav-data.ts convention · giống K1 pattern).
// Bỏ qua section objects (chứa `items: [`, nested braces).
const items = [...navCode.matchAll(/\{[^{}]*\bhref:\s*'([^']+)'[^{}]*\}/g)]
  .map((m) => ({ href: m[1], body: m[0] }));

const founderOnlyHrefs = items
  .filter((it) => /\bfounderOnly:\s*true(?=\s*[,}])/.test(it.body))
  .map((it) => it.href)
  .sort();

// K7a-v2 (2026-08-16 · D101a): +/settings/catalog founderOnly ⇒ danh sách +1 = 8.
// K1a-NAV6 (2026-08-29 · D291·D302 §5-B MASTER phán γ): +/management (Activity
// Log) founderOnly TẠM ⇒ danh sách +1 = 9. K3c wave-3 UPGRADE sang gate 2-layer
// permKey activity_log.
const expectedFounderOnly = [
  '/api-keys',
  '/audit-log',
  '/management',
  '/security',
  '/settings/catalog',
  '/settings/crawler-tokens',
  '/settings/identity-reveal',
  '/users',
  '/webhooks',
  '/workspaces',
].sort();

assert(
  founderOnlyHrefs.length === 10,
  `nav-data.ts có ĐÚNG 10 mục founderOnly (K1a-NAV6 +/management · D468 +/settings/identity-reveal · thấy ${founderOnlyHrefs.length}: ${JSON.stringify(founderOnlyHrefs)})`,
);
assert(
  JSON.stringify(founderOnlyHrefs) === JSON.stringify(expectedFounderOnly),
  `9 href founderOnly khớp danh sách chốt: ${JSON.stringify(expectedFounderOnly)}`,
);

// ─── (c) GATED_FEATURES = 6 · discovery-schedule trong GATED_HREFS ───────────
console.log('\n▪ (c) GATED_FEATURES = 6 key · /settings/discovery-schedule nằm trong GATED_HREFS');

const gatedFeatureBlock = featuresCode.match(/export\s+const\s+GATED_FEATURES\s*=\s*\{[\s\S]*?\}\s*as\s+const/);
assert(!!gatedFeatureBlock, 'features.ts có declaration `export const GATED_FEATURES = { … } as const`');

const gatedKeys = gatedFeatureBlock
  ? [...gatedFeatureBlock[0].matchAll(/^\s*'([a-z][a-z0-9.-]*)':\s*\{/gm)].map((m) => m[1])
  : [];
assert(
  gatedKeys.length === 6,
  `GATED_FEATURES có ĐÚNG 6 key (thấy ${gatedKeys.length}: ${JSON.stringify(gatedKeys)})`,
);

// GATED_HREFS suy ra từ giá trị GATED_FEATURES — kiểm href discovery-schedule
// nằm trong 1 entry của khối GATED_FEATURES (neo giá trị literal).
assert(
  !!gatedFeatureBlock && /href:\s*'\/settings\/discovery-schedule'/.test(gatedFeatureBlock[0]),
  '/settings/discovery-schedule là href trong 1 entry GATED_FEATURES (⇒ GATED_HREFS chứa nó)',
);

// ─── (d) Gác 2 lớp cho gated · ÂM showMoney ──────────────────────────────────
console.log('\n▪ (d) visibleSectionsForRole gát 2 LỚP cho gated · ÂM không dùng showMoney');

// K1a-NAV6 V3 (2026-08-29 · D067·D044·D183 · MASTER phán): gated 2 LỚP nay =
// (workspace grant D073) + (per-user tick permKey D067·D044·D183). Bậc FOUNDER
// KHÔNG còn là floor cho gated — LEADER/STAFF có tick per-user THẤY được. Cấu
// trúc code chuyển từ 2 điều kiện phẳng (grant + role) sang khối lồng:
//   if (gated.has(it.href) && !isElevated) {
//     if (!granted.has(it.href)) return false;  // Layer 1 · workspace grant
//     const permKey = hrefToToolPermKey(it.href);
//     if (!permKey || !toolPermKeys.has(permKey)) return false;  // Layer 2 tick
//   }
// (d1) Lớp workspace (nhóm THẮNG · D73)
const grantedGuardRe = /if\s*\(\s*gated\.has\s*\(\s*it\.href\s*\)\s*&&\s*!\s*isElevated\s*\)\s*\{[\s\S]{0,200}?if\s*\(\s*!\s*granted\.has\s*\(\s*it\.href\s*\)\s*\)\s*return\s+false\s*;/;
assert(
  grantedGuardRe.test(navCode),
  '(d1) LỚP 1 (workspace grant D073): trong khối `if (gated.has && !isElevated)` có `if (!granted.has) return false;`',
);

// (d2) Lớp tick per-user (K1a-NAV6 V3 · D067 vế "LEADER/STAFF cần tick"):
// dùng hrefToToolPermKey → toolPermKeys.has. THAY thế floor FOUNDER cũ.
const permKeyGuardRe = /const\s+permKey\s*=\s*hrefToToolPermKey\s*\(\s*it\.href\s*\)[\s\S]{0,120}?toolPermKeys\.has\s*\(\s*permKey\s*\)/;
assert(
  permKeyGuardRe.test(navCode),
  '(d2) LỚP 2 (tick per-user D067·D044·D183): dùng hrefToToolPermKey + toolPermKeys.has(permKey)',
);
// (d2b) ÂM: KHÔNG còn floor `!isFounderOrAbove` cho gated (K1a-NAV6 V3 đảo)
const oldRoleFloorRe = /if\s*\(\s*gated\.has\s*\(\s*it\.href\s*\)\s*&&\s*!\s*isElevated\s*&&\s*!\s*isFounderOrAbove\s*\)\s*return\s+false\s*;/;
assert(
  !oldRoleFloorRe.test(navCode),
  '(d2b) ÂM · KHÔNG còn floor `!isFounderOrAbove` cho gated (K1a-NAV6 V3 đảo · thay bằng tick per-user)',
);

// (d3) ÂM: KHÔNG dùng showMoney trong nav-data.ts (chống mượn vai — lần 8)
assert(
  !/\bshowMoney\b/.test(navCode),
  '(d3) nav-data.ts KHÔNG chứa showMoney (chống mượn vai · [[role-borrowing-antipattern]])',
);

// ─── (e) ÂM · chống hồi quy D27: section System vẫn adminOnly = LEADER+ ──────
console.log('\n▪ (e) ÂM · D27: section System vẫn adminOnly · isAdmin vẫn LEADER-trở-lên');

// (e1) K1a-NAV6 rename 'system' → 'admin'; adminOnly giữ nguyên trên section.
const adminSectionRe = /\bkey:\s*'admin'[\s\S]{0,500}?\badminOnly:\s*true\b/;
assert(
  adminSectionRe.test(navCode),
  '(e1) section key=\'admin\' (K1a-NAV6 rename từ \'system\' · D302) có adminOnly: true (D27 giữ)',
);

// (e2) isAdmin vẫn = isLeaderOrAbove (KHÔNG siết nhầm sang isElevated hay
// isFounderOrAbove — LEADER phải giữ được quyền vào section System)
const isAdminAssignRe = /\bisAdmin\s*=\s*isLeaderOrAbove\b/;
assert(
  isAdminAssignRe.test(navCode),
  '(e2) isAdmin vẫn = isLeaderOrAbove (nếu siết sang isElevated/isFounderOrAbove thì D27 vỡ)',
);

// (e3) elevatedOnly count = 6 sau K1c (T6: /audit-log rời sang founderOnly · D78)
const elevatedOnlyCount = [...navCode.matchAll(/\belevatedOnly:\s*true\b/g)].length;
assert(
  elevatedOnlyCount === 6,
  `(e3) elevatedOnly = 6 sau K1c (từ 7 baseline K1b · D78 rời /audit-log · thấy ${elevatedOnlyCount})`,
);

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
