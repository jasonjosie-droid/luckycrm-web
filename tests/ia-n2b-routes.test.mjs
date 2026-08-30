// IA/N2b (2026-08-12) · SOURCE-TRUTH GUARD cho hành vi route.
// KT/K2b (2026-08-14) · V5 rebase: đích /projects → /affiliate-offers (D64).
// §HF-TOMBSTONE-SWEEP (2026-08-30) · 6 tombstones deleted (Jason phán α ·
//   consistent policy pre-golive risk=0). Guard sections (a)(b)(c) removed —
//   guard target files (campaigns/page.tsx · anomalies/page.tsx · ai/page.tsx)
//   deleted, guard purpose defunct. KEEP list bumped: /tasks + /operations
//   moved to DEAD_LINKS.
// §HF-SEARCH (2026-08-30) · /search deleted (CommandPalette Ctrl+K covers
//   100%). /search moved KEEP → DEAD_LINKS.
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ
// second-copy-always-drifts). Bất biến kiểm 2 điều (post-sweep):
//
//   (d) dead-link (§2.1b-a) KHÔNG có page.tsx thật (control: /dashboard tồn tại).
//       Sau §HF-TOMBSTONE-SWEEP + §HF-SEARCH: +7 dead-link (/ai · /anomalies
//       · /campaigns · /campaigns/overview · /operations · /tasks · /search)
//       — legacy bookmarks 404.
//   (e) route trong danh sách "GIỮ" đều còn page.tsx
//       (/alerts · /treasury/fund · /affiliate-offers)
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều:
//   • SAI: xoá /alerts/page.tsx → ĐỎ (e) ·
//     ĐÚNG-VIẾT-KHÁC: rename page.tsx thành file tạm rồi khôi phục → XANH.
// Revert đột biến bằng `cp` backup ở scratchpad — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const APP_DASH = join(ROOT, 'src', 'app', '(dash)');

const DASHBOARD_PAGE  = join(APP_DASH, 'dashboard', 'page.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N2b · route behavior source-truth guard (post §HF-TOMBSTONE-SWEEP · 30/08)');

// (a)(b)(c) removed by §HF-TOMBSTONE-SWEEP — guard target files deleted.

// ─── (d) dead-link KHÔNG có page.tsx thật (§2.1b-a + §HF-TOMBSTONE-SWEEP) ──
console.log('\n▪ (d) dead-link KHÔNG có page.tsx thật');

const DEAD_LINKS = [
  '/treasury',              // chỉ có treasury/layout.tsx, không có page
  '/settings/proxy-pool',
  '/settings/storage',
  '/tools/currency',
  '/tools/duns',
  // §HF-TOMBSTONE-SWEEP (30/08 · Jason α · pre-golive risk=0): 6 tombstones deleted.
  // Legacy bookmarks → 404. Consumers (Widget.tsx · lib/search.ts · api/search/route.ts)
  // updated to point at /employees/tasks directly.
  '/ai',
  '/anomalies',
  '/campaigns',
  '/campaigns/overview',
  '/operations',
  '/tasks',
  // §HF-SEARCH (30/08 · Jason α · CommandPalette Ctrl+K covers 100%): /search deleted.
  '/search',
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
  '/alerts',           // rời nav · bell AppBar link đến · route giữ
  '/treasury/fund',    // Finance section · route sống (khác /treasury)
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

// Strip block/line comments (kept for NotificationBell phụ assert below).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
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
