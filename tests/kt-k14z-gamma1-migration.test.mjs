// K14z-γ-1 · MIGRATE 18 handler `hasWsRole` inline scope-handler → `checkApiRole`
// (D163 6 vế · D166 · D167 SAMPLE-first · L33)
//
// Khối này = tiếp nối K14z-β. 19 scope handler còn sót sau β. MASTER SAMPLE-first
// (D167) phát hiện 3 sub-pattern: 3A (single role) · 3B (multi-role per action) ·
// 3C (scope-only 0 hasWsRole). Ship γ-1:
//   · 18 file migrate template A/B (17× 3A + 3B: accounts/bulk · treasury/expense)
//   · 1  file SKIP (treasury/fund · 3C · 0 hasWsRole trong cả file)
//   · 1  outlier VERIFY only (analytics-hub/export · pattern P-D memberOpaque404,
//        đề xuất D168 exemption riêng nếu Jason muốn đóng verdict)
//   · 4  exemption vào K14_AUDIT_EXEMPTIONS.json (E11 canGrant/canOwn · isMgr logic)
//
// Mệnh đề (§0.2 luật 8f — SÀN):
//   M1 · migrated file dùng `checkApiRole('X')` (V2 template áp)
//   M2 · migrated file có `guard instanceof Response` (V2 template áp)
//   M3 · migrated file KHÔNG còn cặp `requireSession + if-hasWsRole-return-403`
//        adjacent (pattern đầu handler γ-1 phải xoá; cho phép hasWsRole ở CHỖ
//        KHÁC — accounts/bulk per-action check, treasury/expense LEADER short-circuit)
//   M4 · treasury/fund KHÔNG có hasWsRole (3C scope-only · skip cả file)
//   M5 · K14_AUDIT_EXEMPTIONS.json có 4 mục γ-1 mới (D166 · schema đúng)
//   M6 · analytics-hub/export outlier KHÔNG có hasWsRole (verify pattern P-D opaque404)
//
// Đột biến 2 chiều:
//   MUT M1: đổi 1 file migrated về pattern cũ → M1 ĐỎ
//   MUT M3: giữ 1 file có cặp pattern cũ trong 18 → M3 ĐỎ (đảo chiều)
//   MUT M4: thêm hasWsRole vào treasury/fund → M4 ĐỎ
//   MUT M5: xoá 1 mục exemption → M5 ĐỎ

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// 18 file migrated bởi K14z-γ-1. Xếp theo template.
// - 17 × Template A (single role per handler; nhiều file có N handler cùng role)
// - 2  × Template B (multi-role per action: accounts/bulk STAFF+LEADER+FOUNDER,
//                    treasury/expense STAFF + LEADER short-circuit)
// Trùng nhau ở accounts/bulk (POST base STAFF là template B); treasury/expense (POST
// base STAFF là template B). Cả hai được kiểm bằng M1 role='STAFF' + M3 âm.
const MIGRATED = [
  { file: 'src/app/api/accounts/bulk/route.ts',                      roles: ['STAFF'] },
  { file: 'src/app/api/admin/taxonomy/route.ts',                     roles: ['STAFF', 'FOUNDER'] },
  { file: 'src/app/api/offers/route.ts',                             roles: ['LEADER'] },
  { file: 'src/app/api/offers/[id]/route.ts',                        roles: ['LEADER'] },
  // K-AFFPROFILE-MODEL M2 · 2026-09-13 · D434 Q-AOD-12 a-FULL: /api/offers/[id]/criteria
  //   route DELETED (AffiliateOfferCriterion table + CRITERIA taxonomy retired
  //   entirely). No migration audit needed post-drop.
  // { file: 'src/app/api/offers/[id]/criteria/route.ts',               roles: ['LEADER'] },  // deleted D434
  { file: 'src/app/api/offers/[id]/enrich/route.ts',                 roles: ['LEADER'] },
  { file: 'src/app/api/offers/[id]/enrich-apply/route.ts',           roles: ['LEADER'] },
  // K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D420/D426 · R-M4):
  //   /api/offers/[id]/reveal-password RETIRED to 410 Gone (reveal moved to
  //   /api/affiliate-accounts/[id]/reveal-password). Removed from migration
  //   audit list; the migrated FOUNDER-gate assertion no longer applies.
  // { file: 'src/app/api/offers/[id]/reveal-password/route.ts',        roles: ['FOUNDER'] },  // retired
  { file: 'src/app/api/reports/route.ts',                            roles: ['FOUNDER'] },
  { file: 'src/app/api/reports/[id]/route.ts',                       roles: ['FOUNDER'] },
  { file: 'src/app/api/telegram/route.ts',                           roles: ['FOUNDER'] },
  { file: 'src/app/api/telegram/[id]/route.ts',                      roles: ['FOUNDER'] },
  { file: 'src/app/api/treasury/assignments/route.ts',               roles: ['STAFF'] },
  { file: 'src/app/api/treasury/cards/route.ts',                     roles: ['FOUNDER'] },
  { file: 'src/app/api/treasury/expense/route.ts',                   roles: ['STAFF'] },
  { file: 'src/app/api/webhooks/route.ts',                           roles: ['FOUNDER'] },
  { file: 'src/app/api/webhooks/[id]/route.ts',                      roles: ['FOUNDER'] },
  { file: 'src/app/api/webhooks/[id]/test/route.ts',                 roles: ['FOUNDER'] },
];

// 3C skip file (treasury/fund) — verify M4 không có hasWsRole trong cả file.
const SKIP_3C = 'src/app/api/treasury/fund/route.ts';

// Outlier verify (analytics-hub/export) — P-D pattern memberOpaque404 (D168+ đề xuất).
const OUTLIER = 'src/app/api/analytics-hub/export/route.ts';

// Exemption sổ (D166 · 4 mục γ-1 mới + 1 cũ K14z-α timeframe.ts = 5 tổng).
const EXEMPTIONS_PATH = join(ROOT, 'plans/20260814-kien-toan-lkcrm/K14_AUDIT_EXEMPTIONS.json');
const GAMMA1_RULE_IDS = [
  'R-ai-key-governance-canGrant@2026-08-16',
  'R-ai-key-governance-canOwn@2026-08-16',
  'R-scanner-hasWsRole-filter@2026-08-20', // payroll + search cùng ruleId
];

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K14z-γ-1 · migration 18 scope handler hasWsRole inline → checkApiRole');

// ── M1+M2 DƯƠNG · MIGRATED file dùng `checkApiRole('X')` template + guard instanceof
console.log('\n▶ M1+M2 DƯƠNG · MIGRATED dùng checkApiRole + guard instanceof Response');
for (const { file, roles } of MIGRATED) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  for (const role of roles) {
    const re = new RegExp(`await\\s+checkApiRole\\(['"]${role}['"]\\)`);
    assert(re.test(src), `M1 ${file} · có checkApiRole('${role}')`);
  }
  assert(/guard\s+instanceof\s+Response/.test(src), `M2 ${file} · có guard instanceof Response`);
}

// ── M3 ÂM · pattern gate CŨ (const session = await requireSession() adjacent
//    if (!await hasWsRole ...) return ...403) KHÔNG còn ở migrated files
console.log('\n▶ M3 ÂM · pattern gate cũ (requireSession + if-hasWsRole-return-403 adjacent) đã xoá');
const OLD_GATE_ADJACENT = /const\s+session\s*=\s*await\s+requireSession\s*\(\s*\)\s*;\s*\n\s*if\s*\(\s*!\s*\(?\s*await\s+hasWsRole\s*\(\s*session\s*,\s*['"](STAFF|LEADER|FOUNDER)['"]\s*\)/;
for (const { file } of MIGRATED) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  const hit = OLD_GATE_ADJACENT.test(src);
  assert(!hit, `M3 ${file} · KHÔNG còn cặp requireSession + if-hasWsRole-return-403`);
}

// ── M4 · treasury/fund (3C scope-only) — 0 hasWsRole trong cả file
console.log('\n▶ M4 · treasury/fund (3C skip) — 0 hasWsRole trong cả file');
const fundSrc = readFileSync(join(ROOT, SKIP_3C), 'utf8');
assert(
  !/\bhasWsRole\s*\(/.test(fundSrc),
  `M4 ${SKIP_3C} · 0 lời gọi hasWsRole (dùng requireTreasuryRead/Write custom gate)`,
);

// ── M5 · K14_AUDIT_EXEMPTIONS.json có 4 mục γ-1 mới (D166)
console.log('\n▶ M5 · K14_AUDIT_EXEMPTIONS.json — 4 mục γ-1 đã thêm');
const exJson = JSON.parse(readFileSync(EXEMPTIONS_PATH, 'utf8'));
assert(Array.isArray(exJson.exemptions), 'M5 · exemptions[] tồn tại');
const rulesInFile = new Set((exJson.exemptions ?? []).map((e) => e.ruleId));
for (const rid of GAMMA1_RULE_IDS) {
  assert(rulesInFile.has(rid), `M5 · exemption có ruleId=${rid}`);
}
// 4 route γ-1 cụ thể (ai/grants · ai/keys · payroll · search)
const routesExpected = ['/api/ai/grants POST', '/api/ai/keys POST', '/api/payroll GET', '/api/search GET'];
const routesInFile = new Set((exJson.exemptions ?? []).map((e) => e.route).filter(Boolean));
for (const r of routesExpected) {
  assert(routesInFile.has(r), `M5 · exemption có route="${r}"`);
}

// ── M6 · analytics-hub/export outlier VERIFY: 0 hasWsRole (pattern P-D opaque404)
console.log('\n▶ M6 · analytics-hub/export outlier — 0 hasWsRole (P-D memberOpaque404)');
const outSrc = readFileSync(join(ROOT, OUTLIER), 'utf8');
assert(
  !/\bhasWsRole\s*\(/.test(outSrc),
  `M6 ${OUTLIER} · 0 lời gọi hasWsRole`,
);
assert(
  /forbidden403/.test(outSrc) && !/memberOpaque404/.test(outSrc) && !/status:\s*404/.test(outSrc),
  `M6 ${OUTLIER} · de-opaqued to 403 via forbidden403 (Block 3 · D465/D471 · was memberOpaque404 opaque 404)`,
);
// K-WHITEWASH Block 3 (D465/D471): the outlier's opaque-404 (memberOpaque404) is
// flipped to an honest 403 (forbidden403) — role/admin gate, not cross-tenant.

// ── SUMMARY
console.log(`\n▶ kt/K14z-γ-1 TOTAL: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
