// IA/N1b-4 (2026-08-14) — SOURCE-TRUTH GUARD cho khối "Giao offer cho nhân viên".
//
// 6 bất biến (đọc file thật bằng readFileSync — feedback-test-guard-reads-source):
//
//   (a) AssignEmployeeButton: 'use client' dòng đầu · PATCH đúng
//       `/api/offers/${offerId}` · có nhánh gửi `null` khi rỗng (gỡ gán).
//   (b) AdsTab: nút "Giao ref" cũ KHÔNG còn (neo trong thân li ref row) ·
//       nút "＋ Thêm ref" VẪN `disabled` (assert riêng 2 chiều).
//   (c) AdsTab import + render <AssignEmployeeButton …/>.
//   (d) AdsTab nạp employees 1 lần: `visibleEmployeesFilter` xuất hiện +
//       `findMany` KHÔNG nằm trong thân `.map(`.
//   (e) page.tsx render <AssignEmployeeButton …/> gate `canManageOffer`
//       + assert NGƯỢC: KHÔNG khớp `showMoney && <AssignEmployeeButton`
//       (feedback-role-borrowing-antipattern R3).
//   (f) `src/app/api/offers/[id]/route.ts` KHÔNG đổi shape: vẫn chứa
//       `visibleEmployeesFilter` + `hasWsRole(session, 'LEADER')`
//       (backend 0 dòng mới — NT3 shipped).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều — dán output CẢ HAI chiều vào ship
// report. Revert bằng `cp` backup ĐÍCH (never-git-checkout-uncommitted).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// Strip block + JSX + line comments để guard không kêu oan text trong docstring.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ ia/N1b-4 · giao offer cho nhân viên source-truth guard');

// ═════════════════════════════════════════════════════════════════════════
// §a · AssignEmployeeButton.tsx client component
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) AssignEmployeeButton · client + PATCH + null branch');

const btnPath = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'AssignEmployeeButton.tsx');
const btnRaw = readFileSync(btnPath, 'utf8');
const btnSrc = stripComments(btnRaw);

// (a-1) 'use client' dòng đầu.
assert(
  /^'use client'/.test(btnRaw) || /^"use client"/.test(btnRaw),
  '(a-1) AssignEmployeeButton là client component (`use client` dòng đầu)',
);
// (a-2) fetch PATCH đúng `/api/offers/${offerId}`.
assert(
  /fetch\s*\(\s*`\/api\/offers\/\$\{offerId\}`/.test(btnSrc),
  '(a-2) fetch(`/api/offers/${offerId}`) với template literal',
);
assert(
  /method\s*:\s*['"]PATCH['"]/.test(btnSrc),
  '(a-3) method PATCH',
);
// (a-4) Có nhánh gửi `null` khi rỗng (gỡ gán) — regex neo body construction.
assert(
  /assignedEmployeeId\s*:\s*[a-zA-Z_$][\w$]*\s*===\s*['"]{2}\s*\?\s*null\s*:\s*Number\s*\(/.test(btnSrc),
  '(a-4) body có nhánh `X === "" ? null : Number(X)` cho gỡ gán',
);
// (a-5) Select có option "— (không gán)" (giao diện gỡ gán).
assert(
  /—\s*\(không gán\)/.test(btnSrc),
  '(a-5) UI có option "— (không gán)"',
);
// (a-6) router.refresh() sau khi OK.
assert(
  /router\.refresh\s*\(\s*\)/.test(btnSrc),
  '(a-6) gọi router.refresh() sau PATCH thành công',
);

// ═════════════════════════════════════════════════════════════════════════
// §b · AdsTab · nút "Giao ref" cũ đã tháo · "＋ Thêm ref" giữ disabled
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) AdsTab · Giao ref bật · ＋ Thêm ref giữ disabled');

const adsTabPath = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'AdsTab.tsx');
const adsTabRaw = readFileSync(adsTabPath, 'utf8');
const adsTabSrc = stripComments(adsTabRaw);

// (b-1) Neo THÂN vòng lặp ref row — extract từ `refs.map((r)` đến `))` đóng
// map. Nếu vẫn còn `disabled` trong thân này ⇒ nút Giao ref chưa bật.
const refsMapRe = /refs\.map\s*\(\s*\(r\)\s*=>\s*\(([\s\S]*?)\)\s*\)\s*\}/;
const refsMapMatch = adsTabSrc.match(refsMapRe);
assert(!!refsMapMatch, '(b-1) tìm thấy thân `refs.map((r) => (…))` trong AdsTab');
const refRowBody = refsMapMatch ? refsMapMatch[1] : '';
// Nút Giao ref cũ có `disabled` + `title="Hộp thoại giao ref…"` — CẢ 2 phải mất.
assert(
  !/disabled\b/.test(refRowBody),
  '(b-2) thân ref row KHÔNG còn `disabled` (nút Giao ref đã bật)',
);
assert(
  !/Hộp thoại giao ref/.test(refRowBody),
  '(b-3) thân ref row KHÔNG còn title "Hộp thoại giao ref …" (nợ đã vá)',
);
// (b-4) Nút "＋ Thêm ref" VẪN giữ disabled (scope KHÁC, ngoài phạm vi N1b-4).
// Extract khối header (trước ul) — chứa nút "＋ Thêm ref".
const headerRe = /<header[\s\S]*?<\/header>/;
const headerMatch = adsTabSrc.match(headerRe);
assert(!!headerMatch, '(b-4) tìm thấy khối <header> chứa nút ＋ Thêm ref');
const headerBody = headerMatch ? headerMatch[0] : '';
// (b-5) Nút "＋ Thêm ref" vẫn tồn tại — nhận cả rename hợp lý (VD "＋ Ref mới"):
// chỉ neo prefix "＋" trong header (chuỗi này duy nhất chỉ dùng cho nút này).
assert(
  /＋/.test(headerBody),
  '(b-5) nút "＋ …" vẫn hiển thị (accept rename label · scope N1a V1b không đụng)',
);
assert(
  /<button[\s\S]*?\bdisabled\b[\s\S]*?＋/.test(headerBody) ||
    /＋[\s\S]*?<\/button>[\s\S]*?<button[\s\S]*?\bdisabled\b/.test(headerBody) ||
    /disabled\b/.test(headerBody),
  '(b-6) nút "＋ …" vẫn `disabled` (scope N1a V1b — CẤM đụng, feedback-debug-scope-narrow-kiss)',
);

// (b-7) THÂN ref row có gate `canManageOffer` cho <AssignEmployeeButton>.
// Presence-only để chấp cả 3 form: `X && <Y>`, `X ? <Y> : Z`, `!X ? Z : <Y>`.
// Comment đã stripComments — không lo false positive text.
assert(
  /canManageOffer/.test(refRowBody) && /<AssignEmployeeButton/.test(refRowBody),
  '(b-7) thân ref row có `canManageOffer` + <AssignEmployeeButton> (gate hiện diện, bất kỳ form)',
);
// (b-8) Assert NGƯỢC (R3 · role-borrowing) — TOÀN FILE AdsTab KHÔNG dùng
// `showMoney` làm gate <AssignEmployeeButton> (đối xứng với (e-4) page.tsx).
assert(
  !/showMoney\s*(?:&&|\?)\s*[\s\S]{0,120}?<AssignEmployeeButton/.test(adsTabSrc),
  '(b-8) AdsTab KHÔNG gate `showMoney` trước <AssignEmployeeButton> (R3 · role-borrowing)',
);

// ═════════════════════════════════════════════════════════════════════════
// §c · AdsTab import + render <AssignEmployeeButton>
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) AdsTab · import + render <AssignEmployeeButton>');

assert(
  /import\s+\{[^}]*\bAssignEmployeeButton\b[^}]*\}\s+from\s+['"]\.\/AssignEmployeeButton['"]/.test(adsTabSrc),
  '(c-1) AdsTab IMPORT AssignEmployeeButton từ ./AssignEmployeeButton',
);
assert(
  /<AssignEmployeeButton\s/.test(adsTabSrc),
  '(c-2) AdsTab render <AssignEmployeeButton …/>',
);

// ═════════════════════════════════════════════════════════════════════════
// §d · AdsTab nạp employees 1 lần ngoài `.map`
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) AdsTab · employees findMany ngoài vòng map (không N+1)');

assert(
  /import\s+\{[^}]*\bvisibleEmployeesFilter\b[^}]*\}\s+from\s+['"]@\/lib\/access['"]/.test(adsTabSrc),
  '(d-1) AdsTab IMPORT visibleEmployeesFilter từ @/lib/access',
);
assert(
  /visibleEmployeesFilter\s*\(/.test(adsTabSrc),
  '(d-2) AdsTab gọi visibleEmployeesFilter(…)',
);
assert(
  /prisma\.employee\.findMany\s*\(/.test(adsTabSrc),
  '(d-3) AdsTab gọi prisma.employee.findMany(…)',
);
// (d-4) findMany KHÔNG nằm trong thân `refs.map((r) => (…))` — chống N+1.
assert(
  !/findMany/.test(refRowBody),
  '(d-4) `findMany` KHÔNG xuất hiện trong thân ref row map (CẤM N+1)',
);

// ═════════════════════════════════════════════════════════════════════════
// §e · <AssignEmployeeButton> gate canManageOffer + assert NGƯỢC (R3 role-borrowing)
// ═════════════════════════════════════════════════════════════════════════
// K-AOD-β (2026-09-14 · D398 §STAFF · Q-AOD-06 D429 sibling) — the header
// action-cluster in page.tsx was retired; the assign action moves into the
// cockpit STAFF panel per spec:315-343, rendered via
// `<AssignEmployeeButton mode="assign-one" .../>` inside
// `src/components/cockpit/OfferCockpitView.tsx`. The (e-*) guards re-anchor
// there so the R3 invariant (canManageOffer gate · NOT showMoney) still gets
// caught by mutation, exactly at its new home. page.tsx invariants (e-5/e-6)
// stay because both `canManageOffer` and `showMoney` are still declared and
// consumed by ProfileTab / AdsTab / cockpit skin.
console.log('\n▪ (e) OfferCockpitView · <AssignEmployeeButton> gate canManageOffer (KHÔNG showMoney) · page.tsx keeps split intent constants');

const pagePath = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', 'page.tsx');
const pageRaw = readFileSync(pagePath, 'utf8');
const pageSrc = stripComments(pageRaw);
const offerViewPath = join(SRC, 'components', 'cockpit', 'OfferCockpitView.tsx');
const offerViewRaw = readFileSync(offerViewPath, 'utf8');
const offerViewSrc = stripComments(offerViewRaw);

// (e-1 · relocated) OfferCockpitView IMPORTs AssignEmployeeButton from the
// [id]/_components sibling (β threads offer + canManageOffer down from
// page.tsx into cockpit skin).
assert(
  /import\s+\{[^}]*\bAssignEmployeeButton\b[^}]*\}\s+from\s+['"][^'"]*_components\/AssignEmployeeButton['"]/.test(offerViewSrc),
  '(e-1) OfferCockpitView IMPORTs AssignEmployeeButton từ [id]/_components/AssignEmployeeButton (β relocation · D398 §STAFF)',
);
// (e-2 · relocated) STAFF panel renders <AssignEmployeeButton mode="assign-one" .../>
assert(
  /<AssignEmployeeButton\s[^>]*mode=["']assign-one["']/.test(offerViewSrc),
  '(e-2) STAFF panel renders <AssignEmployeeButton mode="assign-one" .../> per spec:327',
);
// (e-3 · relocated) Gate = canManageOffer (POSITIVE) — gate the STAFF row
// actions block that contains the button. `canManageOffer && ( <> ... )`.
assert(
  /canManageOffer\s*(?:&&|\?)[\s\S]{0,400}?<AssignEmployeeButton/.test(offerViewSrc),
  '(e-3) gate `canManageOffer` (`&&` or `? :`) precedes <AssignEmployeeButton> in STAFF panel',
);
// (e-4 · relocated) R3 assert NGƯỢC: KHÔNG khớp `showMoney` làm gate — role-borrowing check re-anchored to β home.
assert(
  !/showMoney\s*(?:&&|\?)\s*[\s\S]{0,120}?<AssignEmployeeButton/.test(offerViewSrc),
  '(e-4) KHÔNG gate `showMoney` trước <AssignEmployeeButton> (R3 · role-borrowing · β home)',
);
// (e-5) `canManageOffer` PHẢI declared riêng, tách với `showMoney`. page.tsx keeps the split intent.
assert(
  /const\s+canManageOffer\s*=/.test(pageSrc),
  '(e-5) page.tsx GIỮ `const canManageOffer = …` riêng (ý định hành động nghiệp vụ)',
);
assert(
  /const\s+showMoney\s*=/.test(pageSrc),
  '(e-6) page.tsx GIỮ `const showMoney = …` riêng (ý định mask MEMBER)',
);

// ═════════════════════════════════════════════════════════════════════════
// §f · API route KHÔNG đổi (backend 0 dòng mới)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (f) API route.ts · backend 0 dòng mới (NT3 shipped)');

const routePath = join(SRC, 'app', 'api', 'offers', '[id]', 'route.ts');
const routeRaw = readFileSync(routePath, 'utf8');
const routeSrc = stripComments(routeRaw);

// (f-1) Vẫn IMPORT visibleEmployeesFilter (N1a shipped, khối này không đụng).
assert(
  /import\s+\{[^}]*\bvisibleEmployeesFilter\b[^}]*\}\s+from\s+['"]@\/lib\/access['"]/.test(routeSrc),
  '(f-1) route vẫn IMPORT visibleEmployeesFilter (backend không đổi)',
);
// (f-2) Vẫn gate LEADER (K14z-γ-1 20/08: migrated hasWsRole→checkApiRole, semantic tương đương).
assert(
  /(hasWsRole\s*\(\s*session\s*,\s*['"]LEADER['"]\s*\)|checkApiRole\(['"]LEADER['"]\))/.test(routeSrc),
  '(f-2) route vẫn gate LEADER (hasWsRole hoặc checkApiRole · RBAC-3 default)',
);
// (f-3) Vẫn có nhánh raw === null → data.assignedEmployeeId = null.
assert(
  /raw\s*===\s*null\s*\)\s*\{[\s\S]*?data\.assignedEmployeeId\s*=\s*null/.test(routeSrc),
  '(f-3) route vẫn có nhánh gỡ gán (raw === null → data.assignedEmployeeId = null)',
);

// ═════════════════════════════════════════════════════════════════════════
console.log(`\n${fail === 0 ? '✓' : '✗'} ia/N1b-4 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
