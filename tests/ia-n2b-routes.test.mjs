// IA/N2b (2026-08-12) · SOURCE-TRUTH GUARD cho hành vi route.
// KT/K2b (2026-08-14) · V5 rebase: đích /projects → /affiliate-offers (D64).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ
// second-copy-always-drifts). Bất biến kiểm 5 điều (EXECUTOR §4b V8):
//
//   (a) /campaigns/page.tsx là redirect('/affiliate-offers')
//       — whitelist target: chỉ chấp nhận đích '/affiliate-offers' (không /affiliate-offers/new,
//         không /dashboard). Đột biến 2 chiều mẫu trong docstring EXECUTOR.
//   (b) /anomalies/page.tsx render "Removed in IA v2" + nút Open Alerts trỏ /alerts
//       — KHÔNG là 404 câm · KHÔNG throw notFound()
//   (c) /ai/page.tsx là REDIRECT tới /analytics-hub/ai — CẬP NHẬT SAU N8 SHIP
//       (13/08). Nội dung "chờ N8 dựng" của N2b đã đóng vòng ở N8 V3 (khối N8
//       cook /analytics-hub/ai/page.tsx trước, rồi redirect /ai ở cuối). Guard
//       này chuyển sang kiểm redirect đúng đích; chi tiết đầy đủ ở
//       tests/ia-n8-finance-surface.test.mjs (f). Giữ ở đây một assertion tối
//       thiểu để N2b không kêu oan trên hành vi mới của cùng file.
//   (d) 5 dead-link (§2.1b-a) KHÔNG có page.tsx thật (control: /dashboard tồn tại)
//   (e) route trong danh sách "GIỮ" đều còn page.tsx
//       (/tasks · /alerts · /search · /treasury/fund · /operations · /affiliate-offers)
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều:
//   • SAI: đổi redirect /campaigns → '/affiliate-offers/new' → ĐỎ (a) ·
//     ĐÚNG-VIẾT-KHÁC: đổi biến trung gian `const target = '/affiliate-offers'` → XANH.
//   • SAI: /anomalies render notFound() → ĐỎ (b) ·
//     ĐÚNG-VIẾT-KHÁC: đổi tên component RemovedPage → LegacyRedirectStub → XANH.
//   • SAI: /ai/page.tsx thêm redirect('/analytics-hub') → ĐỎ (c) ·
//     ĐÚNG-VIẾT-KHÁC: giữ nội dung /ai, thêm comment '// N8 xử' → XANH.
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const APP_DASH = join(ROOT, 'src', 'app', '(dash)');

const CAMPAIGNS_PAGE  = join(APP_DASH, 'campaigns', 'page.tsx');
const ANOMALIES_PAGE  = join(APP_DASH, 'anomalies', 'page.tsx');
const AI_PAGE         = join(APP_DASH, 'ai', 'page.tsx');
const DASHBOARD_PAGE  = join(APP_DASH, 'dashboard', 'page.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N2b · route behavior source-truth guard');

// Strip block/line comments để guard đọc CODE thật, không kêu vì mô tả trong
// docstring (feedback_source_truth_guard_regex_anchors — neo cú pháp).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

// ─── (a) /campaigns/page.tsx là redirect('/affiliate-offers') ────────────
console.log('\n▪ (a) /campaigns/page.tsx là redirect(\'/affiliate-offers\')');

const campSrc = readFileSync(CAMPAIGNS_PAGE, 'utf8');
const campCode = stripComments(campSrc);

// Import redirect từ next/navigation (không phải next/router)
assert(
  /import\s*\{[^}]*\bredirect\b[^}]*\}\s*from\s*['"]next\/navigation['"]/.test(campCode),
  '/campaigns import { redirect } from next/navigation',
);
// Gọi redirect với đúng đích '/affiliate-offers' (KT/K2b · D64). Chấp CẢ 2 pattern
// (PLAN đột biến 2 chiều):
//   · trực tiếp: `redirect('/affiliate-offers')`
//   · biến trung gian: `const target = '/affiliate-offers'; redirect(target)`
// Positive: có string literal '/affiliate-offers' + có gọi redirect(). Negative:
// KHÔNG có string literal đích SAI (`/affiliate-offers/new`, `/dashboard`, `/projects`, …).
assert(
  /redirect\s*\(/.test(campCode),
  '/campaigns có gọi redirect()',
);
assert(
  /['"]\/affiliate-offers['"]/.test(campCode),
  '/campaigns có string literal \'/affiliate-offers\' (đích redirect, trực tiếp hoặc biến trung gian)',
);
// Chặn đích SAI: bất kỳ `/affiliate-offers/<subpath>` hoặc `/dashboard` xuất hiện
// dưới dạng string literal. Cũng chặn `/projects` (tên cũ đã xoá — D64).
const wrongTargets = [...campCode.matchAll(/['"](\/affiliate-offers\/[a-z-]+|\/dashboard|\/analytics-hub|\/projects[a-z\/-]*)['"]/g)].map((m) => m[1]);
assert(
  wrongTargets.length === 0,
  `/campaigns KHÔNG có đích SAI trong string literal (vi phạm ${wrongTargets.length}${wrongTargets.length ? ': ' + wrongTargets.join(' · ') : ''})`,
);
// Chặn ca vẫn còn prisma query (bằng chứng file chưa được thay thế)
assert(
  !/prisma\.campaign\./.test(campCode),
  '/campaigns KHÔNG còn prisma.campaign.* (list phẳng đã dồn về /affiliate-offers)',
);

// ─── (b) /anomalies/page.tsx là trang bia mộ ──────────────────────────────
console.log('\n▪ (b) /anomalies/page.tsx là trang bia mộ (KHÔNG 404 câm)');

const anomSrc = readFileSync(ANOMALIES_PAGE, 'utf8');
const anomCode = stripComments(anomSrc);

// Chuỗi "Removed in IA v2" phải xuất hiện trong CODE (không phải comment)
assert(
  /Removed in IA v2/.test(anomCode),
  '/anomalies render chuỗi "Removed in IA v2" (giải thích D15, không 404 câm)',
);
// Nút Open Alerts trỏ /alerts — neo cú pháp: href="/alerts" (Link) hoặc "/alerts"
assert(
  /href\s*=\s*['"]\/alerts['"]/.test(anomCode),
  '/anomalies có link href="/alerts" (Open Alerts)',
);
assert(
  /Open Alerts/.test(anomCode),
  '/anomalies render nhãn "Open Alerts"',
);
// Chặn 404 câm: KHÔNG được throw notFound() (chú thích DEMO_PLAN §2 mục 11)
assert(
  !/\bnotFound\s*\(/.test(anomCode),
  '/anomalies KHÔNG throw notFound() (chống 404 câm — DEMO_PLAN §2 mục 11)',
);
// Chặn ca vẫn còn prisma query (bằng chứng file chưa được thay thế)
assert(
  !/prisma\.anomaly/.test(anomCode),
  '/anomalies KHÔNG còn prisma.anomaly* (UI đã đổi, lib giữ nguyên)',
);

// ─── (c) /ai/page.tsx là REDIRECT tới /analytics-hub/ai (SAU N8) ─────────
console.log('\n▪ (c) /ai/page.tsx redirect tới /analytics-hub/ai (chuyển giao N8 V3)');

const aiSrc = readFileSync(AI_PAGE, 'utf8');
const aiCode = stripComments(aiSrc);

// Đích duy nhất chấp nhận: '/analytics-hub/ai' (D14). Đột biến đổi đích khác →
// N8 guard (f) bắt chính xác; đây chỉ giữ contract tối thiểu cho N2b.
assert(
  /redirect\(\s*['"]\/analytics-hub\/ai['"]\s*\)/.test(aiCode),
  "/ai/page.tsx gọi redirect('/analytics-hub/ai') — D14 tab AI thứ 8",
);
// KHÔNG còn prisma query (nội dung đã bê sang analytics-hub/ai/ ở N8 V2)
assert(
  !/prisma\./.test(aiCode),
  '/ai/page.tsx KHÔNG còn prisma query (nội dung ở /analytics-hub/ai/)',
);

// ─── (d) 5 dead-link không có page.tsx thật ──────────────────────────────
console.log('\n▪ (d) 5 dead-link KHÔNG có page.tsx thật (§2.1b-a)');

const DEAD_LINKS = [
  '/treasury',              // chỉ có treasury/layout.tsx, không có page
  '/settings/proxy-pool',
  '/settings/storage',
  '/tools/currency',
  '/tools/duns',
];

for (const dead of DEAD_LINKS) {
  const trimmed = dead.startsWith('/') ? dead.slice(1) : dead;
  const pageAbs = join(APP_DASH, ...trimmed.split('/'), 'page.tsx');
  assert(
    !existsSync(pageAbs),
    `dead-link ${dead} KHÔNG có page.tsx (chấp nhận 404 khi gõ URL trực tiếp)`,
  );
}
// Control DƯƠNG: /dashboard/page.tsx tồn tại (phép đo biết kêu — luật 26)
assert(
  existsSync(DASHBOARD_PAGE),
  '(sanity) /dashboard/page.tsx tồn tại (control cho phép đo (d))',
);

// ─── (e) route "GIỮ" đều còn page.tsx ────────────────────────────────────
console.log('\n▪ (e) route trong danh sách "GIỮ" đều còn page.tsx');

const KEEP = [
  '/tasks',            // rời nav (dashboard TasksCard vẫn deep-link) · route giữ
  '/alerts',           // rời nav · bell AppBar link đến · route giữ
  '/search',           // rời nav · CommandPalette Ctrl+K vẫn mở · route giữ
  '/treasury/fund',    // Finance section · route sống (khác /treasury)
  '/operations',       // KT/K2b · D64 · redirect fallback cho nhãn section Operations
  '/affiliate-offers', // KT/K2b · D64 · đổi tên từ /projects
];
for (const keep of KEEP) {
  const trimmed = keep.startsWith('/') ? keep.slice(1) : keep;
  const pageAbs = join(APP_DASH, ...trimmed.split('/'), 'page.tsx');
  assert(
    existsSync(pageAbs),
    `route giữ ${keep} còn page.tsx`,
  );
}

// ─── PHỤ: NotificationBell wire /alerts (V7) ─────────────────────────────
console.log('\n▪ phụ: NotificationBell dropdown link /alerts (V7)');

const bellSrc = readFileSync(join(ROOT, 'src', 'components', 'NotificationBell.tsx'), 'utf8');
const bellCode = stripComments(bellSrc);
assert(
  /href\s*=\s*['"]\/alerts['"]/.test(bellCode),
  'NotificationBell.tsx có link href="/alerts" (D16 — bell = entry-point Alerts v2)',
);

console.log(`\n▶ done · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
