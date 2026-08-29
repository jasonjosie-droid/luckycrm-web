// K2a · ROUTE-CLEANUP (2026-08-14) — source-truth guard 4 nhóm bất biến.
//
// Bối cảnh: chuỗi IA v2 để lại 3 route sống ngoài ý muốn. K1 (1b00906) bịt lỗ
// quyền; K2a dọn rác — CHƯA đổi tên (việc đổi /projects → /affiliate-offers ở K2b).
//
// Bất biến kiểm 4 nhóm:
//   (a) tasks/page.tsx: có redirect() (từ next/navigation) TỚI /employees/tasks;
//       KHÔNG còn `prisma.`, KHÔNG còn `TasksClient`. Regex TOLERANT — cho phép
//       `redirect('/employees/tasks')` LẪN dạng `const T='/employees/tasks';
//       redirect(T)` (đây là dạng viết-khác hợp lệ, không được ĐỎ nhầm).
//   (b) src/app/(dash)/affiliate/ KHÔNG TỒN TẠI (existsSync = false)
//   (c) nav-data.ts có item /alerts (neo value literal `href: '/alerts'`) VÀ
//       tổng href = 43 (K1 baseline 42 · +1 Alerts · D49)
//   (d) ÂM: src/app/api/reports/ VẪN TỒN TẠI (existsSync = true) — chống xoá
//       nhầm theo ghi chú D3 lỗi thời; 2 API blended-roi + summary phục vụ
//       ReportsClient.tsx (5 call-site) VÀ report-engine.
//
// stripComments TRƯỚC khi regex — file docstring/comment có thể nhắc chữ khoá
// đang cấm; không strip thì guard tự bắn tay.
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (dán RAW trong ship report):
//   • Cặp 1: xoá dòng /alerts khỏi nav → (c) ĐỎ ·
//     đổi vị trí item /alerts sang section khác → XANH (guard neo tồn tại+tổng)
//   • Cặp 2: xoá thư mục src/app/api/reports/ → (d) ĐỎ ·
//     đổi redirect('/employees/tasks') sang `const T='/employees/tasks';
//     redirect(T)` → (a) phải vẫn XANH (tolerant literal)
// Revert bằng cp từ scratchpad NGOÀI lucky-crm/ — CẤM `git checkout --`.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const TASKS_PAGE_PATH = join(ROOT, 'src/app/(dash)/tasks/page.tsx');
const AFFILIATE_DIR   = join(ROOT, 'src/app/(dash)/affiliate');
const API_REPORTS_DIR = join(ROOT, 'src/app/api/reports');
const NAV_PATH        = join(ROOT, 'src/components/shell/nav-data.ts');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ kt/K2a · ROUTE-CLEANUP guard');

// ─── (a) /tasks bia mộ redirect ───────────────────────────────────────────
console.log('\n▪ (a) tasks/page.tsx là bia mộ redirect (tolerant literal)');

const tasksCode = stripComments(readFileSync(TASKS_PAGE_PATH, 'utf8'));

assert(
  /from\s+['"]next\/navigation['"]/.test(tasksCode) && /import\s*\{[^}]*\bredirect\b[^}]*\}\s+from\s+['"]next\/navigation['"]/.test(tasksCode),
  'tasks/page.tsx import { redirect } từ next/navigation',
);
assert(
  /\bredirect\s*\(/.test(tasksCode),
  'tasks/page.tsx gọi redirect(...) ở body',
);
assert(
  /['"]\/employees\/tasks['"]/.test(tasksCode),
  "tasks/page.tsx có literal '/employees/tasks' (redirect trực tiếp HOẶC qua biến — tolerant)",
);
assert(
  !/\bprisma\./.test(tasksCode),
  'tasks/page.tsx KHÔNG còn prisma.* (đã gỡ query cũ)',
);
assert(
  !/\bTasksClient\b/.test(tasksCode),
  'tasks/page.tsx KHÔNG còn TasksClient (đã xoá cùng thư mục)',
);
assert(
  !existsSync(join(ROOT, 'src/app/(dash)/tasks/TasksClient.tsx')),
  'TasksClient.tsx KHÔNG tồn tại (đã xoá — không ai import ngoài chính nó)',
);

// ─── (b) /affiliate biến mất ──────────────────────────────────────────────
console.log('\n▪ (b) src/app/(dash)/affiliate/ đã xoá');

assert(
  !existsSync(AFFILIATE_DIR),
  'src/app/(dash)/affiliate/ KHÔNG tồn tại (D3 đến hạn — Leaderboard N3 đã live)',
);

// ─── (c) /alerts vào nav + tổng 43 ────────────────────────────────────────
console.log('\n▪ (c) /alerts trong nav + tổng href = 43 (D49)');

const navCode = stripComments(readFileSync(NAV_PATH, 'utf8'));

assert(
  /href:\s*'\/alerts'/.test(navCode),
  "nav-data.ts có item value literal `href: '/alerts'`",
);
const hrefMatches = [...navCode.matchAll(/href:\s*'([^']+)'/g)].map((m) => m[1]);
assert(
  hrefMatches.length === 46,
  `Tổng href trong nav-data.ts = 46 (K1a-NAV6 · D291·D302 +/management · xoá section Ads gộp 4 item Operations · đếm được ${hrefMatches.length})`,
);
// Đối chứng: /alerts đúng trong danh sách (chống assertion (c) qua nhờ khai
// literal trong docstring — dù đã stripComments, đây là double-check)
assert(
  hrefMatches.includes('/alerts'),
  '(sanity) /alerts nằm trong danh sách href (guard biết kêu — luật 26)',
);

// ─── (d) ÂM: /api/reports/ CÒN — chống xoá nhầm theo D3 lỗi thời ─────────
console.log('\n▪ (d) ÂM: src/app/api/reports/ CÒN TỒN TẠI (chống xoá nhầm)');

assert(
  existsSync(API_REPORTS_DIR),
  'src/app/api/reports/ CÒN — phục vụ ReportsClient.tsx (5 call-site) + report-engine (2 API)',
);
assert(
  existsSync(join(API_REPORTS_DIR, 'blended-roi/route.ts')),
  '(sanity) api/reports/blended-roi/route.ts CÒN — import report-engine',
);
assert(
  existsSync(join(API_REPORTS_DIR, 'summary/route.ts')),
  '(sanity) api/reports/summary/route.ts CÒN — import report-engine',
);

console.log(`\n▶ done · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
