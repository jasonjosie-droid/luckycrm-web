// K3a-v2 · ĐƠN VỊ + GIÁ MUA (2026-08-15) — source-truth guard 8 nhóm + 5 test hành vi.
//
// D86 (huỷ K3a bản cũ · E8/E9/E10) · D88 (PIN/PO thuộc chiều NƠI GIỮ · K9b) ·
// D89 (Currency dùng chung toàn hệ — không workspaceId) · D90 (Loại TK DANH SÁCH MỞ · Taxonomy) ·
// D30a (nhãn hệ giá mua ≠ Wise-frozen) · SHEET §1 công thức rate tháng.
//
// V-FIX-1 · V-FIX-2 · V-FIX-3 (MASTER phán quyết 15/08):
//   • accountType KHÔNG hằng, KHÔNG CHECK — SoT ở bảng Taxonomy(kind='ACCOUNT_TYPE').
//   • startsWith('USD') bị bắt · E8 quay lại qua cửa sau — guard mới bắt mọi biến thể suy ra
//     đơn vị từ tên mã (array/Set/startsWith/includes/regex/switch-case ≥2).
//
// 8 nhóm cấu trúc (regex trên source đọc thật — luật §0.2 số 8d):
//   (a) Currency: `code UNIQUE` · KHÔNG parity/is1to1/usdEquivalent · KHÔNG workspaceId (D89)
//   (b) ÂM · KHÔNG suy ra đơn vị từ tên mã (E8 · V-FIX-3): array/Set/startsWith/includes/regex/switch
//   (c) CampaignTopup 5 vế · ÂM: feeAmount/amountUsd/rateUsd KHÔNG phải cột lưu
//   (d) rateOfMonth chia cho lượng ĐÍCH · ÂM: KHÔNG chia cho source
//   (e) ÂM · KHÔNG nơi nào nhân Bonus với tỷ giá (D31b · D86)
//   (f) topupRepo scope workspaceId (RULE-2)
//   (g) V-FIX-1 · Taxonomy tồn tại + migration seed 4 hàng ACCOUNT_TYPE + partial unique index
//   (h) V-FIX-1 · ÂM: KHÔNG CHECK constraint accountType · DƯƠNG: route validate qua truy vấn Taxonomy
//
// 5 test hành vi trên rate.mjs THUẦN (import hàng thật, không mock).
//
// Nghiệm thu ĐỎ→XANH bằng ≥4 cặp đột biến — RAW dán trong ship report.
// Backup TRONG scratchpad NGOÀI `lucky-crm/` (feedback_backup_outside_tsc_scope_and_pipe_exit_trap).
// Restore bằng `cp` (feedback_never_git_checkout_uncommitted).

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const SCHEMA_PATH    = join(ROOT, 'prisma/schema.prisma');
const RATE_MJS_PATH  = join(ROOT, 'src/lib/treasury/rate-math.mjs');
const REPO_PATH      = join(ROOT, 'src/lib/treasury/repo.ts');
const TOPUP_API_PATH = join(ROOT, 'src/app/api/treasury/topup/route.ts');
const SRC_ROOT       = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K3a-v2 · ĐƠN VỊ + GIÁ MUA · guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const schemaCode = readFileSync(SCHEMA_PATH, 'utf8');  // raw — Prisma keep

const CURRENCY_TOKENS = ['USD', 'USDT', 'USDC', 'EUR', 'GBP', 'VND'];

// ─── (a) Currency table structure ───────────────────────────────────────
console.log('\n▪ (a) Currency: code UNIQUE · KHÔNG parity/is1to1/usdEquivalent · KHÔNG workspaceId (D89)');

const curBlockMatch = schemaCode.match(/model\s+Currency\s*\{([\s\S]*?)\n\}/);
assert(curBlockMatch !== null, '(a1) schema.prisma · tìm thấy block model Currency');
const curBlock = curBlockMatch ? curBlockMatch[1] : '';
assert(/\bcode\s+String\s+@unique/.test(curBlock), '(a2) Currency.code String @unique');
assert(
  !/\b(parity|is1to1|usdEquivalent|usdRateDefault)\b/i.test(curBlock),
  '(a3) ÂM · KHÔNG cột parity/is1to1/usdEquivalent (D86 · E8)',
);
assert(
  !/\bworkspaceId\b/.test(curBlock),
  '(a4) ÂM · KHÔNG cột workspaceId trong Currency (D89 · ngoại lệ RULE-2)',
);

// ─── (b) ÂM · KHÔNG suy ra đơn vị từ tên mã (V-FIX-3 · cửa sau) ────────
console.log('\n▪ (b) ÂM · KHÔNG suy ra đơn vị từ tên mã: array/Set/startsWith/includes/regex/switch (E8 · V-FIX-3)');

// Allowlist: boundary API ngoài / parser tài liệu ngoài — không phải danh mục domain LKCRM.
// Không phải "suy ra đơn vị" trong logic vận hành, mà là ràng buộc do API/text ngoài đặt.
const CURRENCY_LIST_ALLOWLIST = [
  'src/lib/util/wise-currency.ts',        // boundary Wise API (danh sách hỗ trợ của Wise)
  'src/lib/parsers/affiliate-policy.ts',  // parser text policy ngoài — trích số tiền có kèm currency code
];

// D457 · estimator decoupled (D454) · USD/VNĐ toggle là display-unit label (D455 label-only),
// KHÔNG money-engine unit-inference → exempt scope khỏi (b1) currency-code scan (phủ cả α bid + β revenue).
const ESTIMATOR_EXEMPT_DIRS = [
  'src/lib/estimator/',
  'src/app/(dash)/bid-calculator/',
  'src/app/(dash)/revenue-planner/',
];

// Heuristic: JSX text/attribute values chứa dấu '/' thường (VD "USD/VND", "Số dư / Nợ (USD)")
// làm regex-on-code false positive. Áp dụng regex-literal detection CHỈ cho .ts/.mjs/.js;
// còn .tsx vẫn kiểm mọi cửa sau khác (startsWith/includes/switch/array).
function scanBackdoors(rel, src) {
  const stripped = stripComments(src);
  const isTsx = rel.endsWith('.tsx');
  const hits = [];

  // 1. Array/Set literal với ≥2 mã đơn vị: ['USD','USDT'] | new Set(['USD','USDT']) …
  const arrayRegex = /(?:\[|new\s+Set\s*\(\s*\[)\s*(['"])([A-Z]{3,6})\1(?:\s*,\s*(['"])([A-Z]{3,6})\3){1,}/g;
  let m;
  while ((m = arrayRegex.exec(stripped)) !== null) {
    const tokens = [...m[0].matchAll(/['"]([A-Z]{3,6})['"]/g)].map((x) => x[1]);
    if (tokens.filter((t) => CURRENCY_TOKENS.includes(t)).length >= 2) {
      hits.push({ kind: 'array/set-literal', snippet: m[0].slice(0, 80) });
    }
  }

  // 2. .startsWith('USD'|…) — bắt E8 cửa sau như MASTER dùng để bắt bug ở lần v1.
  const startsRe = /\.startsWith\s*\(\s*(['"])([A-Z]{3,6})\1/g;
  while ((m = startsRe.exec(stripped)) !== null) {
    if (CURRENCY_TOKENS.includes(m[2])) hits.push({ kind: 'startsWith', snippet: m[0] });
  }

  // 3. .includes('USD'|…) trên mã đơn vị.
  const includesRe = /\.includes\s*\(\s*(['"])([A-Z]{3,6})\1/g;
  while ((m = includesRe.exec(stripped)) !== null) {
    if (CURRENCY_TOKENS.includes(m[2])) hits.push({ kind: 'includes', snippet: m[0] });
  }

  // 4. Regex literal chứa mã đơn vị: /USD/ /^USDT/ /USD[A-Z]?/ …
  //    CHỈ cho .ts/.mjs/.js — .tsx dễ false positive vì JSX text có dấu '/' (VD "USD/VND").
  if (!isTsx) {
    const regexPatRe = /\/[^\/\n]{0,200}\b(USD|USDT|USDC|EUR|GBP|VND)\b[^\/\n]{0,200}\/[gimsuy]*/g;
    while ((m = regexPatRe.exec(stripped)) !== null) {
      hits.push({ kind: 'regex-on-code', snippet: m[0].slice(0, 100) });
    }
  }

  // 5. switch/case: ≥2 case labels là mã đơn vị trong CÙNG file (1 case đơn = so sánh
  //    thường; 2+ case labels = xây lookup theo tên mã ⇒ CẤM).
  const caseRe = /case\s+(['"])([A-Z]{3,6})\1\s*:/g;
  const caseHits = [];
  while ((m = caseRe.exec(stripped)) !== null) {
    if (CURRENCY_TOKENS.includes(m[2])) caseHits.push(m[0]);
  }
  if (caseHits.length >= 2) {
    for (const s of caseHits) hits.push({ kind: 'switch-case', snippet: s });
  }

  return hits;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next' || name === '__snapshots__') continue;
      walk(p, out);
    } else if (/\.(ts|tsx|mjs|js)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}

const allSrc = walk(SRC_ROOT);
const violations = [];
for (const p of allSrc) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (rel.startsWith('tests/')) continue;
  if (CURRENCY_LIST_ALLOWLIST.includes(rel)) continue;
  if (ESTIMATOR_EXEMPT_DIRS.some((d) => rel.startsWith(d))) continue; // D457
  const hits = scanBackdoors(rel, readFileSync(p, 'utf8'));
  for (const h of hits) violations.push({ rel, ...h });
}
assert(
  violations.length === 0,
  `(b1) ÂM · KHÔNG file src/ nào suy ra đơn vị từ tên mã (${violations.length} vi phạm)` +
    (violations.length
      ? '\n    ' + violations.slice(0, 8).map((v) => `${v.rel} [${v.kind}]: ${v.snippet}`).join('\n    ')
      : ''),
);

// ─── (c) CampaignTopup 5 vế + ÂM cột lưu cũ ─────────────────────────────
console.log('\n▪ (c) CampaignTopup: 5 vế đủ · ÂM: feeAmount/amountUsd/rateUsd KHÔNG phải cột lưu');

const topupBlockMatch = schemaCode.match(/model\s+CampaignTopup\s*\{([\s\S]*?)\n\}/);
assert(topupBlockMatch !== null, '(c1) schema.prisma · tìm thấy block model CampaignTopup');
const topupBlock = topupBlockMatch ? topupBlockMatch[1] : '';

assert(/\bamount\s+Decimal\b/.test(topupBlock),           '(c2) amount Decimal — lượng ĐÍCH (Quỹ Ads)');
assert(/\bamountSource\s+Decimal\?/.test(topupBlock),     '(c3) amountSource Decimal? — lượng NGUỒN (Tiền Chuyển)');
assert(/\bcurrencyId\s+Int\?/.test(topupBlock),           '(c4) currencyId Int? — FK Currency (SoT · D89)');
assert(/\brateVndPerUnit\s+Decimal\?/.test(topupBlock),   '(c5) rateVndPerUnit Decimal? — ₫/1 đơn vị');
assert(!/\bfeeAmount\s+Decimal/.test(topupBlock),         '(c6-ÂM) feeAmount KHÔNG phải cột (phí=source−dest)');
assert(!/\bamountUsd\s+Decimal/.test(topupBlock),         '(c7-ÂM) amountUsd KHÔNG phải cột (bug A · D86)');
assert(!/\brateUsd\s+Decimal/.test(topupBlock),           '(c8-ÂM) rateUsd KHÔNG phải cột (đổi tên → rateVndPerUnit)');

// ─── (d) rateOfMonth chia lượng ĐÍCH ────────────────────────────────────
console.log('\n▪ (d) rate.mjs: rateOfMonth chia lượng ĐÍCH (dest) · ÂM: KHÔNG chia source');

const rateMjs = readFileSync(RATE_MJS_PATH, 'utf8');
const rateMjsStripped = stripComments(rateMjs);
assert(
  /\bsumVnd\s*\/\s*[\w.]*sumDest/.test(rateMjsStripped),
  '(d1) rate.mjs: chia `sumVnd / sumDest` (SHEET §1 dòng 28)',
);
assert(
  !/\/\s*sumSource\b/i.test(rateMjsStripped),
  '(d2-ÂM) rate.mjs: KHÔNG chia sumVnd/sumSource (SHEET §6 điều 6)',
);
assert(
  /sumVnd\s*:\s*0[\s\S]*sumDest\s*:\s*0/.test(rateMjsStripped),
  '(d3) rate.mjs: bucket khởi tạo {sumVnd:0, sumDest:0}',
);
assert(/pickRateWithFallback/.test(rateMjsStripped), '(d4) rate.mjs: có pickRateWithFallback (V3)');

// ─── (e) ÂM · KHÔNG nhân Bonus với tỷ giá ──────────────────────────────
console.log('\n▪ (e) ÂM · KHÔNG nơi nào nhân Bonus với tỷ giá (D31b · D86 · SHEET §2 dòng 63)');

const bonusRateHits = [];
const BONUS_RATE_REGEX = /\b(totalBonus\w*|bonus\w*|thresholdAdvantage\w*)\s*[*×]\s*(rate\w*|fx\w*|convRate\w*)/gi;
const RATE_BONUS_REGEX = /\b(rate\w*|fx\w*|convRate\w*)\s*[*×]\s*(totalBonus\w*|bonus\w*|thresholdAdvantage\w*)/gi;
for (const p of allSrc) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (rel.startsWith('tests/')) continue;
  const stripped = stripComments(readFileSync(p, 'utf8'));
  let m;
  BONUS_RATE_REGEX.lastIndex = 0;
  while ((m = BONUS_RATE_REGEX.exec(stripped)) !== null) bonusRateHits.push({ rel, snippet: m[0] });
  RATE_BONUS_REGEX.lastIndex = 0;
  while ((m = RATE_BONUS_REGEX.exec(stripped)) !== null) bonusRateHits.push({ rel, snippet: m[0] });
}
assert(
  bonusRateHits.length === 0,
  `(e1) ÂM · KHÔNG nhân Bonus với rate/fx (${bonusRateHits.length} vi phạm)` +
    (bonusRateHits.length ? '\n    ' + bonusRateHits.slice(0, 5).map((h) => `${h.rel}: ${h.snippet}`).join('\n    ') : ''),
);

// ─── (f) topupRepo scope workspaceId ────────────────────────────────────
console.log('\n▪ (f) topupRepo query có workspaceId scope (RULE-2)');

const repoStripped = stripComments(readFileSync(REPO_PATH, 'utf8'));
const topupListMatch = repoStripped.match(/topupRepo[\s\S]*?list[\s\S]*?campaignTopup\.findMany[\s\S]*?where\s*:\s*\{([\s\S]*?)\},\s*[\s\S]*?orderBy/);
assert(topupListMatch !== null, '(f1) topupRepo.list … prisma.campaignTopup.findMany');
const listWhere = topupListMatch ? topupListMatch[1] : '';
assert(/workspaceId/.test(listWhere), '(f2) topupRepo.list where có workspaceId (RULE-2)');
const topupCreateMatch = repoStripped.match(/topupRepo[\s\S]*?create[\s\S]*?campaignTopup\.create[\s\S]*?data\s*:\s*\{([\s\S]*?)\},\s*\}\)/);
assert(topupCreateMatch !== null, '(f3) topupRepo.create … prisma.campaignTopup.create');
const createData = topupCreateMatch ? topupCreateMatch[1] : '';
assert(/workspaceId/.test(createData), '(f4) topupRepo.create data có workspaceId (RULE-2)');

// ─── (g) V-FIX-1 · Taxonomy schema + migration seed + partial unique ───
console.log('\n▪ (g) V-FIX-1 · Taxonomy tồn tại · migration seed 4 hàng ACCOUNT_TYPE · partial unique index');

const taxBlockMatch = schemaCode.match(/model\s+Taxonomy\s*\{([\s\S]*?)\n\}/);
assert(taxBlockMatch !== null, '(g1) schema.prisma · tìm thấy block model Taxonomy (M5 kéo lên sớm · D90)');
const taxBlock = taxBlockMatch ? taxBlockMatch[1] : '';
assert(/\bkind\s+String\b/.test(taxBlock),         '(g2) Taxonomy.kind String — cho 1 kind hoặc nhiều kind (K7a)');
assert(/\bvalue\s+String\b/.test(taxBlock),        '(g3) Taxonomy.value String — giá trị nhãn');
assert(/\bworkspaceId\s+Int\?/.test(taxBlock),     '(g4) Taxonomy.workspaceId Int? — nullable cho global vs per-ws');
assert(/\bparentValue\s+String\?/.test(taxBlock),  '(g5) Taxonomy.parentValue String? — 2 bậc cho K7a');
assert(/\bactive\s+Boolean\b/.test(taxBlock),      '(g6) Taxonomy.active Boolean — soft-delete');

const MIG_ROOT = join(ROOT, 'prisma/migrations');
const migFolders = readdirSync(MIG_ROOT).filter((n) => /^\d{14}_kt_k3a/.test(n));
assert(migFolders.length === 1, `(g7) migration K3a-v2 tồn tại đúng 1 folder (found ${migFolders.length})`);
const migSql = migFolders.length === 1 ? readFileSync(join(MIG_ROOT, migFolders[0], 'migration.sql'), 'utf8') : '';

assert(/CREATE\s+TABLE\s+"Currency"/.test(migSql), '(g8) migration CREATE TABLE Currency');
const currencySeedTokens = ['VND', 'USD', 'USDT', 'USDC', 'EUR', 'GBP'];
const curInsertMatch = migSql.match(/INSERT\s+INTO\s+"Currency"[\s\S]*?VALUES([\s\S]*?);/);
const curInsertBlock = curInsertMatch ? curInsertMatch[1] : '';
for (const t of currencySeedTokens) {
  assert(new RegExp(`'${t}'`).test(curInsertBlock), `(g9·${t}) migration seed Currency "${t}"`);
}

assert(/CREATE\s+TABLE\s+"Taxonomy"/.test(migSql), '(g10) migration CREATE TABLE Taxonomy (V-FIX-1)');
const taxSeedValues = ['Invoice', 'Ngưỡng', 'Thường', 'MCC'];
const taxInsertMatch = migSql.match(/INSERT\s+INTO\s+"Taxonomy"[\s\S]*?VALUES([\s\S]*?);/);
const taxInsertBlock = taxInsertMatch ? taxInsertMatch[1] : '';
for (const t of taxSeedValues) {
  assert(new RegExp(`'${t}'`).test(taxInsertBlock), `(g11·${t}) migration seed Taxonomy(ACCOUNT_TYPE) "${t}" (D90 · 4 hàng đầu)`);
}
// 🟥 Partial unique index — bẫy `@@unique` với NULL (feedback_sql_guard_index_same_law)
assert(
  /CREATE\s+UNIQUE\s+INDEX\s+"Taxonomy_kind_value_global_key"[\s\S]*?WHERE\s+"workspaceId"\s+IS\s+NULL/i.test(migSql),
  '(g12) partial unique index (kind,value) WHERE workspaceId IS NULL (global · V-FIX-1)',
);
assert(
  /CREATE\s+UNIQUE\s+INDEX\s+"Taxonomy_workspaceId_kind_value_key"[\s\S]*?WHERE\s+"workspaceId"\s+IS\s+NOT\s+NULL/i.test(migSql),
  '(g13) partial unique index (workspaceId,kind,value) WHERE workspaceId IS NOT NULL (per-ws · V-FIX-1)',
);

// ─── (h) V-FIX-1 · ÂM CHECK accountType · DƯƠNG route dùng Taxonomy ────
console.log('\n▪ (h) V-FIX-1 · ÂM: không CHECK accountType · DƯƠNG: route validate qua Taxonomy');

// (h1-ÂM) KHÔNG có CHECK constraint accountType trong bất kỳ migration nào
const allMigrations = readdirSync(MIG_ROOT)
  .filter((n) => !n.endsWith('.toml'))
  .map((n) => join(MIG_ROOT, n, 'migration.sql'))
  .filter((p) => {
    try { statSync(p); return true; } catch { return false; }
  });
const checkAccountTypeHits = [];
for (const p of allMigrations) {
  const sql = readFileSync(p, 'utf8');
  // Match `CHECK ("accountType" IN (...))` or similar
  if (/CHECK\s*\(\s*"?accountType"?\s+IN\s*\(/i.test(sql)) {
    checkAccountTypeHits.push(relative(ROOT, p).replace(/\\/g, '/'));
  }
}
assert(
  checkAccountTypeHits.length === 0,
  `(h1-ÂM) KHÔNG migration nào có CHECK accountType (${checkAccountTypeHits.length} vi phạm · V-FIX-1)` +
    (checkAccountTypeHits.length ? '\n    ' + checkAccountTypeHits.join('\n    ') : ''),
);

// (h2-ÂM) hằng TOPUP_ACCOUNT_TYPES đã gỡ khỏi mọi file src/
const topupHardcodeHits = [];
for (const p of allSrc) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (rel.startsWith('tests/')) continue;
  const src = readFileSync(p, 'utf8');
  if (/\bTOPUP_ACCOUNT_TYPES\b/.test(src)) topupHardcodeHits.push(rel);
}
assert(
  topupHardcodeHits.length === 0,
  `(h2-ÂM) KHÔNG file src/ nào còn ref TOPUP_ACCOUNT_TYPES (${topupHardcodeHits.length})` +
    (topupHardcodeHits.length ? '\n    ' + topupHardcodeHits.join('\n    ') : ''),
);

// (h3-DƯƠNG) API topup route validate qua truy vấn Taxonomy(kind='ACCOUNT_TYPE').
// K-TOPUP-CRUD-α+ γ extract (2026-09-05 · D354 · D317 vế 1 UNION bump):
// loadAccountTypes moved to shared helper module ../_helpers/account-types.ts so
// the PATCH handler in [id]/route.ts can reuse it — DRY (matches
// _helpers/workspace-scope.ts precedent). Read BOTH the route file and the helper
// file, combine, then assert the Taxonomy findMany call exists somewhere in the
// combined text. Intent (POST validates accountType via Taxonomy) preserved.
const topupApiSrc = stripComments(readFileSync(TOPUP_API_PATH, 'utf8'));
const TOPUP_HELPER_PATH = join(ROOT, 'src/app/api/treasury/topup/_helpers/account-types.ts');
const topupHelperSrc = existsSync(TOPUP_HELPER_PATH)
  ? stripComments(readFileSync(TOPUP_HELPER_PATH, 'utf8'))
  : '';
const topupTaxonomySources = topupApiSrc + '\n' + topupHelperSrc;
assert(
  /prisma\.taxonomy\.findMany\s*\([\s\S]*?kind\s*:\s*['"]ACCOUNT_TYPE['"]/.test(topupTaxonomySources),
  '(h3-DƯƠNG) topup POST validate qua prisma.taxonomy.findMany({kind:"ACCOUNT_TYPE",…}) (V-FIX-1 · K-TOPUP-CRUD-α+ γ extract: split into _helpers/account-types.ts)',
);

// ─── (i) V-HF-3 · Không cặp .mjs/.ts trùng tên gốc trong src/ ──────────
// Ca gốc HOTFIX-1: `rate.mjs` + `rate.ts` cùng tên gốc → webpack phân giải `./rate`
// sang `.mjs` (namespace thiếu `computeRateMatrix` chỉ có ở `.ts`) → trang Fund
// dùng `force-dynamic` không được next build gọi thử → build xanh, deploy xanh,
// vỡ khi Jason mở /treasury/fund. Luật mới §0.2 số 8e.
console.log('\n▪ (i) V-HF-3 · KHÔNG cặp .mjs/.ts trùng tên gốc trong src/ (§0.2 số 8e)');

const mjsFiles = allSrc.filter((p) => p.endsWith('.mjs'));
const collisions = [];
for (const mjs of mjsFiles) {
  const base = mjs.slice(0, -4); // bỏ '.mjs'
  const twinTs = base + '.ts';
  try { statSync(twinTs); collisions.push({ mjs: relative(ROOT, mjs).replace(/\\/g, '/'), ts: relative(ROOT, twinTs).replace(/\\/g, '/') }); }
  catch { /* không có .ts anh em → OK */ }
}
assert(
  collisions.length === 0,
  `(i1) ÂM · KHÔNG cặp .mjs/.ts trùng tên gốc (${collisions.length} vi phạm · §0.2 số 8e)` +
    (collisions.length ? '\n    ' + collisions.map((c) => `${c.mjs} ↔ ${c.ts}`).join('\n    ') : ''),
);

// ─── (j) K3a-v2-FIX-2 · V-F2-3 + V-F2-4 + V-F2-5 · Form/quyền/prompt ──
// (j1) DƯƠNG: FundWorkspace giao diện có gọi POST /api/treasury/topup (5 mắt xích khép).
// (j2) ÂM · form KHÔNG có ô nhập cho phí / TT VNĐ (chúng là số suy ra · D86).
// (j3) ÂM · dropdown loại TK + đơn vị KHÔNG đọc từ hằng trong code — lấy từ prop truyền
//        (page.tsx server-side fetch từ Currency + Taxonomy runtime).
// (j4) DƯƠNG · RateMatrixZone lọc tổ hợp rỗng + có chỗ hiện số tổ hợp bị lọc.
// (j5) V-F2-5 · FundWorkspace 0 lần gọi `prompt(` (đã thay bằng modal · D92b).
// (j6) V-F2-4 · Sàn quyền TREASURY_WRITE khai MỘT chỗ (rbac-gate.ts), 2 route import từ đó,
//        KHÔNG route treasury nào (fund + topup) còn chuỗi 'MEMBER' cho cửa GHI.
console.log('\n▪ (j) K3a-v2-FIX-2 · Form/quyền/prompt (V-F2-1 · V-F2-3 · V-F2-4 · V-F2-5)');

const TOPUP_FORM_PATH   = join(ROOT, 'src/app/(dash)/treasury/fund/_components/TopupFormModal.tsx');
// K4b · D115 · ContribFormModal đã xoá · thay bằng ContributionLedger (nhập kiểu sổ).
// Bất biến "no prompt()" + "POST /api/treasury/fund" chuyển sang file mới.
const CONTRIB_FORM_PATH = join(ROOT, 'src/app/(dash)/treasury/fund/_client/ContributionLedger.tsx');
const RATE_ZONE_PATH    = join(ROOT, 'src/app/(dash)/treasury/fund/_components/RateMatrixZone.tsx');
const FUND_WS_PATH      = join(ROOT, 'src/app/(dash)/treasury/fund/FundWorkspace.tsx');
const RBAC_GATE_PATH    = join(ROOT, 'src/lib/rbac-gate.ts');
const TREASURY_FUND_ROUTE  = join(ROOT, 'src/app/api/treasury/fund/route.ts');
const TREASURY_TOPUP_ROUTE = join(ROOT, 'src/app/api/treasury/topup/route.ts');

const topupFormSrc   = stripComments(readFileSync(TOPUP_FORM_PATH, 'utf8'));
const contribFormSrc = stripComments(readFileSync(CONTRIB_FORM_PATH, 'utf8'));
const rateZoneSrc    = stripComments(readFileSync(RATE_ZONE_PATH, 'utf8'));
const fundWsSrcRaw   = readFileSync(FUND_WS_PATH, 'utf8');
const fundWsSrc      = stripComments(fundWsSrcRaw);
const rbacGateSrc    = stripComments(readFileSync(RBAC_GATE_PATH, 'utf8'));
const fundRouteSrc   = stripComments(readFileSync(TREASURY_FUND_ROUTE, 'utf8'));
const topupRouteSrc  = stripComments(readFileSync(TREASURY_TOPUP_ROUTE, 'utf8'));

// (j1) DƯƠNG · giao diện Fund reach POST /api/treasury/topup (khép mắt "form" trước rỗng).
// K-TOPUP-CRUD-α+ δ (2026-09-05 · D354 · D317 vế 1 UNION bump): TopupFormModal
// now dispatches to `POST /api/treasury/topup` (create) OR `PATCH /api/treasury/topup/${id}`
// (edit) via a `url` variable assigned inside submit() — the URL literal is no
// longer the direct first arg of fetch(). Widen the assertion to check the URL
// literal is PRESENT in the module (any position); the coupling to the fetch()
// call is retained implicitly (TopupFormModal is a focused ~350-line component).
assert(
  /['"]\/api\/treasury\/topup['"]/.test(topupFormSrc),
  '(j1) TopupFormModal reaches POST /api/treasury/topup (K-TOPUP-CRUD-α+ δ: URL now assigned to url var by mode-branch, then fetch(url,...))',
);
assert(
  /TopupFormModal/.test(fundWsSrc) && /showTopupForm/.test(fundWsSrc),
  '(j1b) FundWorkspace mount TopupFormModal khi showTopupForm=true',
);

// (j2) ÂM · form KHÔNG có ô nhập cho phí / TT VNĐ (chúng là số suy ra).
// Detect: <input ... value={feeAmount}> hoặc setFeeAmount / useState feeAmount
assert(
  !/useState\s*\([^)]*\)\s*[.;]?\s*(?:\/\/[^\n]*\s*)*const\s+\[\s*feeAmount|setFeeAmount|value=\{feeAmount|value=\{ttVnd/.test(topupFormSrc),
  '(j2a-ÂM) TopupFormModal KHÔNG state/binding cho `feeAmount` hoặc `ttVnd` (chúng là số suy ra · D86)',
);
// Cách chặt hơn — tìm cụ thể `<input ... value={feeAmount` hoặc setter tên đó
assert(
  !/set\s*[FT]ee\s*[A-Z]/.test(topupFormSrc.replace(/feeDerived|ttVndDerived/g, '')) &&
    !/set\s*Tt[VN]?nd/i.test(topupFormSrc.replace(/feeDerived|ttVndDerived/g, '')),
  '(j2b-ÂM) TopupFormModal KHÔNG setter setFee* / setTtVnd (2 số suy ra, chỉ *Derived readonly)',
);

// (j3) ÂM · dropdown loại TK + đơn vị KHÔNG đọc hằng trong code — lấy từ prop.
// Assert: TopupFormModal nhận `accountTypes` + `currencies` từ props (không hằng inline).
assert(
  /accountTypes\s*:\s*string\[\]/.test(topupFormSrc) && /currencies\s*:\s*CurrencyOpt\[\]/.test(topupFormSrc),
  '(j3a) TopupFormModal Props có accountTypes[] + currencies[] (từ Currency + Taxonomy runtime)',
);
// Guard đã có (b1) chặn hằng đơn vị trong toàn src — nếu ai đưa lại `['USD','USDT']` vào form
// thì (b1) đã bắt. Nhóm (j3) chỉ khẳng định POSITIVE contract của form.

// (j4) DƯƠNG · RateMatrixZone lọc tổ hợp rỗng + có chỗ hiện số tổ hợp bị lọc.
assert(
  /activeCurrencies\s*=\s*allCurrencies\.filter/.test(rateZoneSrc),
  '(j4a) RateMatrixZone lọc `activeCurrencies` (bỏ đơn vị toàn null · V-F2-2)',
);
assert(
  /emptyComboCount/.test(rateZoneSrc) && /tổ hợp.*chưa có dữ liệu/i.test(rateZoneSrc),
  '(j4b) RateMatrixZone hiện dòng "N tổ hợp chưa có dữ liệu" khi có lọc (data_gate: không im lặng)',
);
assert(
  /sourceMonth\s*!==?\s*m/.test(rateZoneSrc) || /isFallback/.test(rateZoneSrc),
  '(j4c) RateMatrixZone phân biệt rate own-month vs fallback (V-F2-2 · ngữ nghĩa D30a)',
);

// (j5) V-F2-5 · FundWorkspace + 2 form KHÔNG dùng `prompt(` nữa (D92b).
// Đo trên source đã strip comment (docstring nhắc "prompt()" là tài liệu, không phải call thật).
const fundWsPromptCount = (fundWsSrc.match(/\bprompt\s*\(/g) || []).length;
assert(fundWsPromptCount === 0, `(j5a-ÂM) FundWorkspace.tsx 0 lần gọi prompt( (D92b · thay bằng modal), thấy ${fundWsPromptCount}`);
assert(
  !/\bprompt\s*\(/.test(topupFormSrc) && !/\bprompt\s*\(/.test(contribFormSrc),
  '(j5b-ÂM) TopupFormModal + ContributionLedger (K4b thay ContribFormModal) KHÔNG dùng prompt(',
);

// (j6) V-F2-4 · Sàn quyền TREASURY_WRITE khai MỘT chỗ + 2 route import.
assert(
  /TREASURY_WRITE_MIN\s*:\s*Role\s*=\s*['"]LEADER['"]/.test(rbacGateSrc) &&
    /export\s+async\s+function\s+requireTreasuryWrite/.test(rbacGateSrc),
  '(j6a-DƯƠNG) rbac-gate.ts khai `TREASURY_WRITE_MIN = LEADER` + export `requireTreasuryWrite` (D92a · 1 nơi)',
);
assert(
  /import\s*\{[^}]*requireTreasuryWrite[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(fundRouteSrc) &&
    /requireTreasuryWrite\s*\(\s*session\s*\)/.test(fundRouteSrc),
  '(j6b-DƯƠNG) /api/treasury/fund POST import + gọi requireTreasuryWrite',
);
assert(
  /import\s*\{[^}]*requireTreasuryWrite[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(topupRouteSrc) &&
    /requireTreasuryWrite\s*\(\s*session\s*\)/.test(topupRouteSrc),
  '(j6c-DƯƠNG) /api/treasury/topup POST import + gọi requireTreasuryWrite',
);
// ÂM: 2 route treasury (fund + topup) KHÔNG còn chuỗi 'MEMBER' cho cửa ghi.
assert(
  !/hasWsRole\s*\([^)]*['"]MEMBER['"]/.test(fundRouteSrc),
  '(j6d-ÂM) /api/treasury/fund route.ts KHÔNG còn hasWsRole(...,"MEMBER") cho cửa ghi',
);
assert(
  !/hasWsRole\s*\([^)]*['"]MEMBER['"]/.test(topupRouteSrc),
  '(j6e-ÂM) /api/treasury/topup route.ts KHÔNG còn hasWsRole(...,"MEMBER") cho cửa ghi',
);
// ÂM: bậc quyền treasury_write khai đúng MỘT nơi (chỉ ở rbac-gate.ts).
const treasuryMinDefs = [];
for (const p of allSrc) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (rel.startsWith('tests/')) continue;
  const src = stripComments(readFileSync(p, 'utf8'));
  if (/TREASURY_WRITE_MIN\s*:\s*Role\s*=/.test(src)) treasuryMinDefs.push(rel);
}
assert(
  treasuryMinDefs.length === 1 && treasuryMinDefs[0] === 'src/lib/rbac-gate.ts',
  `(j6f-ÂM) TREASURY_WRITE_MIN khai đúng 1 nơi (rbac-gate.ts) · thấy ${treasuryMinDefs.length}: ${treasuryMinDefs.join(', ')}`,
);
// K4b · Ledger cũng gọi API fund (thay ContribFormModal · vẫn cùng endpoint).
assert(
  /fetch\s*\(\s*['"]\/api\/treasury\/fund['"]/.test(contribFormSrc),
  '(j6g-DƯƠNG) ContributionLedger (K4b) gọi POST /api/treasury/fund',
);

// ─── (k) K3a-v2-HOTFIX-2 · V-H2-2 · canWrite dùng TREASURY_WRITE (HẸP · chỉ fund/) ──
// Ca gốc: mảng ['SYSTEM','OWNER','ADMIN','MANAGER','LEADER'] ở FundWorkspace:253 —
// danh sách vai TRƯỚC P8, THIẾU `FOUNDER` ⇒ tài khoản FOUNDER thấy trang nhưng 0 nút
// nhập. D94: hotfix HẸP một chỗ, không dựng guard cả-lớp (K11 dọn tổng).
// (k1) ÂM: FundWorkspace KHÔNG khai mảng tên vai nào (chống bản chép lệch lịch P8).
// (k2) DƯƠNG: canWrite đến từ PROP + fund/page.tsx tính qua requireTreasuryWrite.
// (k3) ÂM: fund/page.tsx KHÔNG có mảng vai (không san bằng canWrite bằng tay).
console.log('\n▪ (k) HOTFIX-2 · canWrite qua TREASURY_WRITE (HẸP · fund/ only)');

const FUND_PAGE_PATH = join(ROOT, 'src/app/(dash)/treasury/fund/page.tsx');
const fundPageSrc = stripComments(readFileSync(FUND_PAGE_PATH, 'utf8'));

// (k1) ÂM · FundWorkspace.tsx không khai mảng chứa ≥2 tên vai chuẩn.
// Tên vai: SYSTEM · FOUNDER · LEADER · MEMBER · OWNER · ADMIN · MANAGER · MEDIA_BUYER · VIEWER.
const ROLE_TOKENS = ['SYSTEM', 'FOUNDER', 'LEADER', 'MEMBER', 'OWNER', 'ADMIN', 'MANAGER', 'MEDIA_BUYER', 'VIEWER'];
const roleArrayRe = /(?:\[|new\s+Set\s*\(\s*\[)\s*(['"])([A-Z_]{4,16})\1(?:\s*,\s*(['"])([A-Z_]{4,16})\3){1,}/g;
const roleHits = [];
let mRole;
while ((mRole = roleArrayRe.exec(fundWsSrc)) !== null) {
  const tokens = [...mRole[0].matchAll(/['"]([A-Z_]{4,16})['"]/g)].map((x) => x[1]);
  const roleCount = tokens.filter((t) => ROLE_TOKENS.includes(t)).length;
  if (roleCount >= 2) roleHits.push({ raw: mRole[0].slice(0, 100), tokens });
}
assert(
  roleHits.length === 0,
  `(k1-ÂM) FundWorkspace.tsx KHÔNG khai mảng tên vai (${roleHits.length} vi phạm · D94 HOTFIX-2)` +
    (roleHits.length ? '\n    ' + roleHits.slice(0, 3).map((h) => `${h.raw} [${h.tokens.join(',')}]`).join('\n    ') : ''),
);

// (k2a) DƯƠNG · fund/page.tsx tính canWrite qua building block `canWriteTreasury` — cùng
// bậc D92a (đọc CHÍNH TREASURY_WRITE_MIN nội bộ rbac-gate.ts, khớp `requireTreasuryWrite`).
// K6-α-FIX-1 · D169 lối (A): page KHÔNG gõ bậc vai · dùng TÊN VIỆC (can*) · K6-β đổi
// nguồn sang Permission table = sửa thân helper, page 0 dòng. Ranh giới §4.1: cưỡng chế
// đường đi (require* = cửa TỪ CHỐI Response) ≠ khoá thật (can* = boolean UI toggle).
// Loose theo tên biến local (JSX prop giữ nguyên).
assert(
  /import\s*\{[^}]*canWriteTreasury[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(fundPageSrc),
  '(k2a-DƯƠNG) fund/page.tsx import `canWriteTreasury` từ rbac-gate (K6-α-FIX-1 · building block UI · đọc CHÍNH TREASURY_WRITE_MIN)',
);
assert(
  /const\s+\w+\s*=\s*await\s+canWriteTreasury\s*\(\s*session\s*\)/.test(fundPageSrc),
  '(k2b-DƯƠNG) fund/page.tsx: `const <name> = await canWriteTreasury(session)` (D169 · 0 literal vai · loose theo tên)',
);
// (k2c) ÂM · sessionRole prop đã bị bỏ (không còn ở page.tsx pass-down cũng không còn ở FundWorkspace Props).
assert(
  !/sessionRole\s*=/.test(fundPageSrc) && !/sessionRole\s*:\s*string/.test(fundWsSrc),
  '(k2c-ÂM) sessionRole prop đã bị bỏ khỏi page.tsx + FundWorkspace Props (P8 lệch lịch không còn cửa vào)',
);

// (k3) ÂM · fund/page.tsx cũng KHÔNG khai mảng vai (canWrite chỉ đến từ TREASURY_WRITE).
const pageRoleHits = [];
roleArrayRe.lastIndex = 0;
while ((mRole = roleArrayRe.exec(fundPageSrc)) !== null) {
  const tokens = [...mRole[0].matchAll(/['"]([A-Z_]{4,16})['"]/g)].map((x) => x[1]);
  if (tokens.filter((t) => ROLE_TOKENS.includes(t)).length >= 2) pageRoleHits.push({ raw: mRole[0].slice(0, 100), tokens });
}
assert(
  pageRoleHits.length === 0,
  `(k3-ÂM) fund/page.tsx KHÔNG khai mảng tên vai (${pageRoleHits.length} vi phạm)` +
    (pageRoleHits.length ? '\n    ' + pageRoleHits.slice(0, 3).map((h) => `${h.raw}`).join('\n    ') : ''),
);

// ─── 5 TEST HÀNH VI TRÊN rate-math.mjs THUẦN (luật 8d) ─────────────────
console.log('\n▪ 5 test hành vi trên rate-math.mjs thuần (import hàng thật · luật 8d)');

const { ratesByMonth, pickRateWithFallback, aggregateRateForMonth, pickRateWithSource } = await import('../src/lib/treasury/rate-math.mjs');

{
  const rows = [
    { monthKey: '2026-07', ttVnd: 100 * 24000, dest: 95 },
    { monthKey: '2026-07', ttVnd: 100 * 25000, dest: 90 },
  ];
  const rate = aggregateRateForMonth(rows, '2026-07');
  const expected = (100 * 24000 + 100 * 25000) / (95 + 90);
  assert(Math.abs(rate - expected) < 0.01, `(bh1) rate = Σ VNĐ ÷ Σ dest = ${expected.toFixed(2)}`);
  assert(rate > 24000 && rate > 25000, '(bh1b) rate CAO HƠN cả hai rate lẻ (phí nuốt vào giá vốn)');
}
{
  const rows = [{ monthKey: '2026-06', ttVnd: 1_000_000, dest: 40 }];
  const rate = aggregateRateForMonth(rows, '2026-07');
  assert(rate === 25000, `(bh2) tháng rỗng → fallback tháng liền trước · expected 25000, got ${rate}`);
}
{
  const rows = [{ monthKey: '2026-01', ttVnd: 500_000, dest: 20 }];
  const rate = aggregateRateForMonth(rows, '2026-07');
  assert(rate === 25000, `(bh3) rỗng 6 tháng liên tiếp → lùi vô hạn · expected 25000, got ${rate}`);
}
{
  const rowsBefore = [{ monthKey: '2026-05', ttVnd: 1_000_000, dest: 40 }];
  const rowsAfter = [...rowsBefore, { monthKey: '2026-05', ttVnd: 500_000, dest: 25 }];
  const rateBefore = aggregateRateForMonth(rowsBefore, '2026-05');
  const rateAfter = aggregateRateForMonth(rowsAfter, '2026-05');
  assert(rateBefore === 25000, `(bh4a) rate trước hồi tố = 25000, got ${rateBefore}`);
  assert(Math.abs(rateAfter - 1_500_000 / 65) < 0.01, `(bh4b) rate SAU hồi tố = 1,500,000/65, got ${rateAfter}`);
  assert(rateAfter !== rateBefore, '(bh4c) hồi tố → số VNĐ tháng cũ ĐỔI theo (V3)');
}
{
  const rows = [
    { monthKey: '2026-08', ttVnd: 1_000_000, dest: 0 },
    { monthKey: '2026-07', ttVnd: 250_000, dest: 10 },
  ];
  const rate = aggregateRateForMonth(rows, '2026-08');
  assert(rate === 25000, `(bh5) dest=0 → skip · fallback tháng trước · expected 25000, got ${rate}`);
}

// K3a-v2-FIX-2 · V-F2-2 test hành vi cho `pickRateWithSource` (phân biệt own vs fallback).
{
  const rows = [
    { monthKey: '2026-05', ttVnd: 1_000_000, dest: 40 },  // rate 25000
    { monthKey: '2026-07', ttVnd: 500_000,   dest: 20 },  // rate 25000
  ];
  const map = ratesByMonth(rows);
  const own = pickRateWithSource(map, '2026-07');
  assert(own.rate === 25000 && own.sourceMonth === '2026-07', `(bh6a) own-month · sourceMonth === '2026-07', got ${own.sourceMonth}`);
  const fb = pickRateWithSource(map, '2026-08');   // 2026-08 rỗng → fallback từ 2026-07
  assert(fb.rate === 25000 && fb.sourceMonth === '2026-07', `(bh6b) fallback · sourceMonth === '2026-07' (kéo từ tháng trước), got ${fb.sourceMonth}`);
  const skip = pickRateWithSource(map, '2026-06'); // 2026-06 rỗng → fallback từ 2026-05
  assert(skip.rate === 25000 && skip.sourceMonth === '2026-05', `(bh6c) fallback nhiều tháng · sourceMonth === '2026-05', got ${skip.sourceMonth}`);
  const empty = pickRateWithSource(map, '2026-01'); // trước tất cả → cả hai null
  assert(empty.rate === null && empty.sourceMonth === null, `(bh6d) chưa có dữ liệu · cả rate + sourceMonth null`);
}

// ─── Kết luận ──────────────────────────────────────────────────────────
console.log(`\n▶ kt/K3a-v2 · guard: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exitCode = 1;
