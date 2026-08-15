// K1d · BỊT NGUỒN SEED + CÔNG CỤ BẬT SẴN (2026-08-15) — source-truth guard 4 nhóm.
//
// Bối cảnh L21 (INTENT_LOG §4): prod có tài khoản Mastermind ngủ đông
// `owner@luckycrm.net` sinh 29/07 do 2 tài liệu triển khai ghi 2 email seed khác
// nhau + `prisma/seed.mjs` fallback về mật khẩu `lucky123` công khai trong docs.
// D82 (15/08): nhóm mới tự cấp 6 công cụ (opt-out), Mastermind thu lại qua
// /settings/feature-access — trước đó FeatureGrant rỗng suốt nên 5 công cụ ship
// từ chuỗi Nt-1→Nt-4 CHƯA TỪNG hiện với ai ngoài Mastermind.
//
// 4 nhóm bất biến:
//   (a) prisma/seed.mjs KHÔNG còn chuỗi `lucky123` và KHÔNG có `|| '` sau
//       SEED_ADMIN_PASSWORD; có nhánh throw khi thiếu env.
//   (b) `grep -rn "lucky123"` trên docs/ + src/ + file gốc dự án (INSTALL.md,
//       SETUP.md, README.md, DEPLOY.md) = 0. `.env.example` là template người
//       dùng override — nằm ngoài scope guard (deny rule Read(**/.env*)).
//   (c) `grep -rn "owner@luckycrm.net"` trên các file .md/.yml/.example = 0
//       (thống nhất về `owner@luckycrm.local` — khớp docker-compose.yml).
//   (d) src/app/api/workspaces/route.ts IMPORT `FEATURE_KEYS` từ `@/lib/features`
//       + gọi `featureGrant.createMany` bên trong `prisma.$transaction`; ÂM:
//       không có mảng chuỗi khoá gated chép tay (chống RULE-3 vi phạm).
//
// stripComments TRƯỚC khi regex — tự nhắc chữ `lucky123` trong header không được
// làm guard tự bắn. Nghiệm thu ĐỎ→XANH bằng ≥2 cặp đột biến 2 chiều — dán RAW
// ĐỎ + XANH trong ship report. Revert bằng `cp` từ scratchpad NGOÀI lucky-crm/ —
// CẤM `git checkout --`.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');          // lucky-crm/
const REPO = join(ROOT, '..');                // repo root

const SEED_PATH    = join(ROOT, 'prisma/seed.mjs');
const ROUTE_PATH   = join(ROOT, 'src/app/api/workspaces/route.ts');
const FEATURES_PATH = join(ROOT, 'src/lib/features.ts');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K1d · BỊT NGUỒN SEED + CÔNG CỤ BẬT SẴN guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

// ────────────────────────────────────────────────────────────────────────────
// (a) seed.mjs: bỏ fallback + có throw
console.log('\n(a) seed.mjs bỏ fallback mật khẩu · có throw');

const seedRaw = readFileSync(SEED_PATH, 'utf8');
const seedCode = stripComments(seedRaw);

// Không còn `lucky123` (kể cả comment — guard đọc trên RAW để bịt cả log message).
assert(
  !/lucky123/.test(seedRaw),
  '(a1) seed.mjs không còn chứa chuỗi "lucky123" ở đâu (kể cả comment)',
);

// Không có fallback `SEED_ADMIN_PASSWORD || '<literal>'` — neo cú pháp.
// Bắt cả `|| '` và `|| "`.
assert(
  !/SEED_ADMIN_PASSWORD\s*\|\|\s*['"`]/.test(seedCode),
  '(a2) seed.mjs không có fallback literal sau SEED_ADMIN_PASSWORD',
);

// Có gán trực tiếp `const password = process.env.SEED_ADMIN_PASSWORD;` (không ||)
assert(
  /const\s+password\s*=\s*process\.env\.SEED_ADMIN_PASSWORD\s*;/.test(seedCode),
  '(a3) seed.mjs gán `const password = process.env.SEED_ADMIN_PASSWORD;` (không fallback)',
);

// Có nhánh throw khi thiếu env — neo `if (!password)` + `throw new Error`.
assert(
  /if\s*\(\s*!\s*password\s*\)\s*\{[\s\S]{0,200}throw\s+new\s+Error/.test(seedCode),
  '(a4) seed.mjs có `if (!password)` rồi `throw new Error(...)`',
);

// Thông báo throw nhắc `SEED_ADMIN_PASSWORD` — không im lặng.
assert(
  /throw\s+new\s+Error\s*\(\s*['"`][^'"`]*SEED_ADMIN_PASSWORD/.test(seedCode),
  '(a5) message của throw có nhắc tên biến SEED_ADMIN_PASSWORD',
);

// FIX-1 (K1d-FIX-1): không có console.* nào tham chiếu biến `password` — chống
// leak mật khẩu ra stdout log. Neo trên RAW (không strip) để bắt cả comment
// hoá trước dòng log. Bắt mọi `console.<method>(...)` có `${password}` trong
// template literal HOẶC arg thô `password`/`, password`/`(password`.
const consoleLines = seedRaw.split('\n').filter((l) => /\bconsole\.[a-z]+\s*\(/.test(l));
const leakLines = consoleLines.filter((l) => /\bpassword\b/.test(l));
assert(
  leakLines.length === 0,
  `(a6) không console.* nào tham chiếu biến \`password\` (thấy ${leakLines.length} dòng: ${JSON.stringify(leakLines)})`,
);

// ────────────────────────────────────────────────────────────────────────────
// (b) grep tuyệt đối: 0 hit `lucky123` trên docs/ + src/ + file gốc.
console.log('\n(b) 0 hit `lucky123` toàn scope docs/ + src/ + root docs');

const DENY_STRING = 'lucky123';

function* walk(dir, opts = {}) {
  const { skip = new Set(), maxDepth = 20 } = opts;
  const stack = [{ p: dir, d: 0 }];
  while (stack.length) {
    const { p, d } = stack.pop();
    if (d > maxDepth) continue;
    let entries;
    try { entries = readdirSync(p, { withFileTypes: true }); }
    catch { continue; }
    for (const e of entries) {
      if (skip.has(e.name)) continue;
      const full = join(p, e.name);
      if (e.isDirectory()) stack.push({ p: full, d: d + 1 });
      else if (e.isFile()) yield full;
    }
  }
}

const SKIP_DIRS = new Set([
  'node_modules', '.next', '.git', 'dist', 'build', 'coverage',
  'playwright-report', 'test-results',
]);

// Extensions coi là "văn bản" cần soi. Không soi .env* (deny rule + là template).
const TEXT_EXT = /\.(md|mjs|ts|tsx|js|jsx|json|yml|yaml)$/i;

function grepFiles(paths, needle) {
  const hits = [];
  for (const p of paths) {
    let content;
    try { content = readFileSync(p, 'utf8'); }
    catch { continue; }
    if (content.includes(needle)) hits.push(relative(REPO, p).replace(/\\/g, '/'));
  }
  return hits;
}

function collectPaths(root) {
  const out = [];
  for (const f of walk(root, { skip: SKIP_DIRS })) {
    // Bỏ .env* (deny rule + là template người dùng override).
    const base = f.split(/[\\/]/).pop();
    if (base.startsWith('.env')) continue;
    if (!TEXT_EXT.test(f)) continue;
    out.push(f);
  }
  return out;
}

const scopeB = [
  ...collectPaths(join(ROOT, 'docs')),
  ...collectPaths(join(ROOT, 'src')),
  // File gốc dự án cấp cao — INSTALL/SETUP/DEPLOY/README ở cả repo root và lucky-crm root.
  join(REPO, 'INSTALL.md'),
  join(REPO, 'SETUP.md'),
  join(REPO, 'DEPLOY.md'),
  join(REPO, 'README.md'),
  join(REPO, 'DEPLOY_LUCKYCRM.md'),
  join(ROOT, 'README.md'),
].filter((p) => existsSync(p) && statSync(p).isFile());

const hitsB = grepFiles(scopeB, DENY_STRING);
assert(
  hitsB.length === 0,
  `(b1) 0 hit "${DENY_STRING}" trong docs/ + src/ + root docs (thấy: ${JSON.stringify(hitsB)})`,
);

// ────────────────────────────────────────────────────────────────────────────
// (c) 0 hit `owner@luckycrm.net` — thống nhất về `.local`.
console.log('\n(c) 0 hit `owner@luckycrm.net` trên các file tài liệu');

const scopeC = [
  ...collectPaths(join(ROOT, 'docs')),
  ...collectPaths(join(REPO, '.github')),
  join(REPO, 'INSTALL.md'),
  join(REPO, 'SETUP.md'),
  join(REPO, 'DEPLOY.md'),
  join(REPO, 'README.md'),
  join(REPO, 'DEPLOY_LUCKYCRM.md'),
  join(REPO, 'docker-compose.yml'),
  join(ROOT, 'README.md'),
].filter((p) => existsSync(p) && statSync(p).isFile());

const hitsC = grepFiles(scopeC, 'owner@luckycrm.net');
assert(
  hitsC.length === 0,
  `(c1) 0 hit "owner@luckycrm.net" trên tài liệu (thấy: ${JSON.stringify(hitsC)})`,
);

// ────────────────────────────────────────────────────────────────────────────
// (d) workspaces/route.ts: dùng FEATURE_KEYS + createMany trong $transaction
console.log('\n(d) workspaces/route.ts tự cấp 6 công cụ · từ registry · cùng transaction');

const routeRaw  = readFileSync(ROUTE_PATH, 'utf8');
const routeCode = stripComments(routeRaw);

// IMPORT `FEATURE_KEYS` từ `@/lib/features` — neo cú pháp import.
assert(
  /import\s*\{[^}]*\bFEATURE_KEYS\b[^}]*\}\s*from\s*['"]@\/lib\/features['"]/.test(routeCode),
  '(d1) route.ts import FEATURE_KEYS từ @/lib/features',
);

// Có gọi `prisma.$transaction` bọc luồng create.
assert(
  /prisma\.\$transaction\s*\(/.test(routeCode),
  '(d2) route.ts dùng prisma.$transaction để bọc create + grant',
);

// Có gọi `featureGrant.create` (create hoặc createMany đều hợp lệ — nới đúng
// spec V5: ĐÚNG-VIẾT-KHÁC cho phép `for`+`create`).
assert(
  /\bfeatureGrant\.create(Many)?\s*\(/.test(routeCode),
  '(d3) route.ts gọi featureGrant.create(Many)?',
);

// FEATURE_KEYS phải được REFERENCE trong body (không chỉ import) — đếm ≥2:
// 1 ở import statement + ≥1 ở nơi dùng (map/for/spread…). Chống thay bằng mảng
// chuỗi chép tay khi vẫn để nguyên dòng import.
const featureKeysHits = (routeCode.match(/\bFEATURE_KEYS\b/g) || []).length;
assert(
  featureKeysHits >= 2,
  `(d4) route.ts reference FEATURE_KEYS ≥2 lần (import + dùng) — thấy ${featureKeysHits}`,
);

// 🟥 ÂM · RULE-3: KHÔNG có mảng chuỗi feature-key chép tay trong route.ts.
// Nếu có bất kỳ chuỗi 'metaspy.*' hoặc 'campaigns.bulk-generator' cứng
// trong route ⇒ đỏ (registry đã có).
const HARDCODED_KEYS = [
  'campaigns.bulk-generator',
  'metaspy.ads-scanner',
  'metaspy.traffic-analysis',
  'metaspy.affiliate-programs',
  'metaspy.spy-hub',
  'settings.discovery-schedule',
];
const hardHits = HARDCODED_KEYS.filter((k) => routeCode.includes(`'${k}'`) || routeCode.includes(`"${k}"`));
assert(
  hardHits.length === 0,
  `(d5) ÂM · không có feature-key chép tay trong route.ts (thấy: ${JSON.stringify(hardHits)})`,
);

// Verify FEATURE_KEYS registry vẫn có đúng 6 key (D33 · D82).
const featRaw  = readFileSync(FEATURES_PATH, 'utf8');
const featCode = stripComments(featRaw);
const gatedMatches = featCode.match(/'[a-z0-9.-]+':\s*\{\s*href:/g) || [];
assert(
  gatedMatches.length === 6,
  `(d6) FEATURE_KEYS có đúng 6 khoá (thấy ${gatedMatches.length})`,
);

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
