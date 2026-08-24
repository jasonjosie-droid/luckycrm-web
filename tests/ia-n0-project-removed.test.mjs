// IA/N0 (2026-08-12) — SOURCE-TRUTH GUARD sau khi gỡ model Project.
//
// Đọc source thật bằng readFileSync, KHÔNG mirror hằng số (luật mẹ
// second-copy-always-drifts). Bất biến kiểm 4 điều:
//
//   (a) schema.prisma KHÔNG còn `model Project { ... }`
//   (b) src/**/*.{ts,tsx} KHÔNG còn `prisma.project.` (whitelist rỗng)
//   (c) src/lib/cockpit/** KHÔNG còn định danh `\bprojectId\b` (chỉ chấp nhận
//       `\bofferId\b` — rename V4). Comments đã được viết lại không dùng chữ
//       `projectId` nguyên bản.
//   (d) src/lib/cockpit/fetch-data.ts có cache prefix `'c3'` (bump từ c2 vì
//       payload field header id đổi tên trong V4).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều — dán output CẢ HAI chiều vào
// report:
//   • SAI (guard phải đỏ): thêm `model Project { … }` vào schema; ghi
//     `prisma.project.findMany` vào bất kỳ file src; đổi 1 `offerId` →
//     `projectId` trong src/lib/cockpit; đổi `'c3'` → `'c4'` trong fetch-data.
//   • ĐÚNG-VIẾT-KHÁC (guard phải xanh): rename biến local ngoài src/lib/cockpit;
//     thêm bình luận không dùng chữ `projectId`.
// Revert đột biến bằng `cp` backup — TUYỆT ĐỐI KHÔNG `git checkout --`
// (never-git-checkout-uncommitted).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const COCKPIT = join(SRC, 'lib', 'cockpit');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ ia/N0 · project-removed source-truth guard');

// walk .ts/.tsx recursive
function walkSrc(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) out.push(...walkSrc(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

// ─── (a) schema.prisma không còn model Project ────────────────────────────
console.log('\n▪ (a) schema.prisma KHÔNG còn `model Project { ... }`');

const schema = readFileSync(join(ROOT, 'prisma', 'schema.prisma'), 'utf8');
const MODEL_PROJECT_RE = /^model\s+Project\s*\{/m;
assert(
  !MODEL_PROJECT_RE.test(schema),
  'schema.prisma KHÔNG còn khớp `/^model Project \\{/m`',
);
// đối chứng: các model KHÔNG bị guard bắt oan (rename gần đúng vẫn XANH)
assert(
  /^model\s+AffiliateOffer\s*\{/m.test(schema),
  '(sanity) schema.prisma vẫn có `model AffiliateOffer { ... }`',
);

// ─── (b) toàn src không còn `prisma.project.` ─────────────────────────────
console.log('\n▪ (b) src/**/*.{ts,tsx} KHÔNG còn `prisma.project.` (whitelist rỗng)');

const srcFiles = walkSrc(SRC);
const PRISMA_PROJECT_RE = /prisma\.project\./;
const bTrouble = [];
for (const f of srcFiles) {
  const body = readFileSync(f, 'utf8');
  if (PRISMA_PROJECT_RE.test(body)) bTrouble.push(relative(ROOT, f));
}
assert(
  bTrouble.length === 0,
  `KHÔNG file src nào chứa \`prisma.project.\` (đếm được ${bTrouble.length}${bTrouble.length ? ': ' + bTrouble.join(' · ') : ''})`,
);

// ─── (c) src/lib/cockpit/** không còn \bprojectId\b ───────────────────────
console.log('\n▪ (c) src/lib/cockpit/** KHÔNG còn `\\bprojectId\\b` (chỉ chấp nhận `\\bofferId\\b`)');

const cockpitFiles = walkSrc(COCKPIT);
const PROJECT_ID_RE = /\bprojectId\b/;
const cTrouble = [];
for (const f of cockpitFiles) {
  const body = readFileSync(f, 'utf8');
  if (PROJECT_ID_RE.test(body)) cTrouble.push(relative(ROOT, f));
}
assert(
  cTrouble.length === 0,
  `src/lib/cockpit không còn định danh \`projectId\` (đếm được ${cTrouble.length}${cTrouble.length ? ': ' + cTrouble.join(' · ') : ''})`,
);
// đối chứng: rename hợp lệ đã có
const OFFER_ID_RE = /\bofferId\b/;
let cockpitHasOfferId = false;
for (const f of cockpitFiles) {
  if (OFFER_ID_RE.test(readFileSync(f, 'utf8'))) { cockpitHasOfferId = true; break; }
}
assert(
  cockpitHasOfferId,
  '(sanity) src/lib/cockpit CÓ `offerId` — rename thay thế xong',
);

// ─── (d) cache prefix hiện tại trong fetch-data.ts ────────────────────────
// V4 (IA/N0): bump c2→c3 khi rename header id → offerId.
// §K6-β3-b-2 (D226 · 24/08): bump c3→c4 khi thêm segment `tb<0/1>` gate totalBonus.
console.log("\n▪ (d) src/lib/cockpit/fetch-data.ts có cache prefix `'c4'` hiện tại");

const fetchData = readFileSync(join(COCKPIT, 'fetch-data.ts'), 'utf8');
const buildCacheKeyMatch = fetchData.match(/function\s+buildCacheKey[\s\S]*?return\s*\[([\s\S]*?)\]/);
assert(!!buildCacheKeyMatch, 'fetch-data.ts có function buildCacheKey');
if (buildCacheKeyMatch) {
  const body = buildCacheKeyMatch[1];
  assert(
    /['"]c4['"]/.test(body),
    "buildCacheKey body chứa literal `'c4'` (bump c3→c4 sau §K6-β3-b-2)",
  );
  // đối chứng: không còn 'c2' hay 'c3' literal — nếu còn thì bump chưa đúng chỗ
  assert(
    !/['"]c2['"]/.test(body) && !/['"]c3['"]/.test(body),
    "buildCacheKey body KHÔNG còn literal `'c2'`/`'c3'` (chỉ 'c4', tránh prefix song song)",
  );
}

console.log(`\n▶ done · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
