// IA/N1a (2026-08-12) — SOURCE-TRUTH GUARD cho khối N1a.
//
// 4 bất biến (đọc file thật bằng readFileSync — feedback-test-guard-reads-source):
//
//   (a) POST /api/offers create IMPORT normalizeDomain từ canonical (whitelist
//       import path) — CẤM khai lại hàm chuẩn hoá inline trong route.
//   (b) POST /api/offers/[id]/enrich-apply CÓ nhánh kiểm NULL server-side
//       (MANUAL-WINS gate), neo tới ranh giới cú pháp.
//   (c) MEMBER_MASKED_OFFER_FIELDS ghim LUẬT: mọi field TIỀN mới thêm vào
//       schema AffiliateOffer PHẢI có mặt trong list (pattern G3 cockpit
//       — ref plans/20260808-project-cockpit/EXECUTOR_PROMPTS.md:846).
//   (d) scripts/import-research-sheet.mjs KHÔNG còn nhánh skip-vô-điều-kiện
//       — phải phân biệt AUTO_A2-1 vs MANUAL (dùng PARENT_NOTE từ canonical).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến — dán output CẢ HAI chiều vào report.
// Revert bằng `cp` backup (never-git-checkout-uncommitted).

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

console.log('\n▶ ia/N1a · offers API + enrich + import guard');

// ═════════════════════════════════════════════════════════════════════════
// §a · POST create IMPORT domain-normalize
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) POST /api/offers IMPORT normalizeDomain từ canonical');

const offersRoute = readFileSync(join(SRC, 'app', 'api', 'offers', 'route.ts'), 'utf8');

// Whitelist: PHẢI import từ canonical path (`@/lib/domain-normalize` với optional .mjs suffix
// — cùng luật scope tests/cockpit-c-domain-normalize.test.mjs).
const IMPORT_RE = /from\s+['"]@\/lib\/domain-normalize(?:\.mjs)?['"]/;
assert(
  IMPORT_RE.test(offersRoute),
  '(a-1) offers/route.ts import normalizeDomain từ @/lib/domain-normalize(.mjs)',
);
// CẤM khai lại inline: `function normalizeDomain` / `function normDomain` /
// `function norm...` trong file route (case-insensitive vì feedback_grep_case_insensitive_columns).
const INLINE_NORM_RE = /function\s+norm[a-zA-Z]*\s*\(/i;
assert(
  !INLINE_NORM_RE.test(offersRoute),
  '(a-2) offers/route.ts KHÔNG khai lại `function norm...` inline',
);

// ═════════════════════════════════════════════════════════════════════════
// §b · enrich-apply có nhánh kiểm NULL server-side (MANUAL-WINS)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) enrich-apply có nhánh kiểm NULL server-side (MANUAL-WINS)');

const enrichApplyRoute = readFileSync(
  join(SRC, 'app', 'api', 'offers', '[id]', 'enrich-apply', 'route.ts'),
  'utf8',
);
// Server-side re-fetch: PHẢI có `prisma.affiliateOffer.findFirst` hoặc `findUnique`
// (client value không đủ, xem feedback_prisma_json_null_omit_update §Nguyên lý).
const SERVER_FETCH_RE = /prisma\.affiliateOffer\.(findFirst|findUnique)\s*\(/;
assert(
  SERVER_FETCH_RE.test(enrichApplyRoute),
  '(b-1) enrich-apply RE-FETCH existing từ DB (không tin client)',
);
// Gate MANUAL-WINS: neo biểu thức kiểm empty tới ranh giới cú pháp `)` để
// đột biến "if (existing !== undefined)" (nới) bị bắt.
// Chấp nhận biểu thức: `currentValue == null || currentValue === false)` HOẶC
// tách 2 nhánh riêng — miễn có `== null` kèm ranh giới `)` HOẶC `&&`/`||`.
const NULL_GATE_RE = /(?:currentValue|existing\[[^\]]+\]|existing\.[a-zA-Z]+)\s*==\s*null\s*(?:\)|\|\||&&)/;
assert(
  NULL_GATE_RE.test(enrichApplyRoute),
  '(b-2) enrich-apply có nhánh `<current> == null` neo tới `)` / `||` / `&&`',
);
// CẤM biểu thức nới nguy hiểm `!== undefined` (bug pattern): treat undefined
// = empty (nới quá) sẽ skip tất cả field có giá trị mặc định (false, 0…).
const LOOSE_UNDEFINED_RE = /!==\s*undefined\s*\)\s*\{?\s*(?:skipped\.push|data\[)/;
assert(
  !LOOSE_UNDEFINED_RE.test(enrichApplyRoute),
  '(b-3) enrich-apply KHÔNG dùng `!== undefined` làm gate MANUAL-WINS (nới)',
);

// ═════════════════════════════════════════════════════════════════════════
// §c · MEMBER_MASKED_OFFER_FIELDS ghim LUẬT (pattern G3 cockpit)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) MEMBER_MASKED_OFFER_FIELDS ghim LUẬT — field tiền phải có mặt');

const offersConstants = readFileSync(join(SRC, 'lib', 'offers', 'constants.ts'), 'utf8');
// LUẬT chốt danh sách: 4 field tiền TỐI THIỂU bắt buộc mask cho MEMBER
// (commissionPct · minPay · payoutAmount · payoutPct). Đột biến ĐỎ khi:
//   • Xoá bất kỳ 1 trong 4 field ⇒ bất biến này fail
//   • Thêm field tiền mới vào schema nhưng KHÔNG bổ sung vào list ⇒ fail §c-2
const MASK_LIST_MATCH = offersConstants.match(
  /MEMBER_MASKED_OFFER_FIELDS\s*=\s*\[([\s\S]*?)\]\s*as\s+const/,
);
assert(!!MASK_LIST_MATCH, '(c-0) trích được MEMBER_MASKED_OFFER_FIELDS array');
if (MASK_LIST_MATCH) {
  const body = MASK_LIST_MATCH[1];
  for (const f of ['commissionPct', 'minPay', 'payoutAmount', 'payoutPct']) {
    assert(
      new RegExp(`['"]${f}['"]`).test(body),
      `(c-1) MEMBER_MASKED_OFFER_FIELDS chứa '${f}'`,
    );
  }
}

// §c-2: cross-check schema.prisma — mọi field TIỀN mới ở AffiliateOffer
// (commission*/minPay/payout*/*Amount/*Pct) đều PHẢI có trong list mask.
// Đọc block model AffiliateOffer từ schema.
const schema = readFileSync(join(ROOT, 'prisma', 'schema.prisma'), 'utf8');
const modelMatch = schema.match(/model\s+AffiliateOffer\s*\{([\s\S]*?)^\}/m);
assert(!!modelMatch, '(c-2-0) trích được model AffiliateOffer từ schema');
if (modelMatch && MASK_LIST_MATCH) {
  const body = modelMatch[1];
  // Field tiền: khớp identifier kèm loại kiểu tiền: Decimal / Float / Int với
  // hậu tố Amount|Pct HOẶC prefix payout|commission|min|max|fee|adjustment.
  // (không quan tâm loại chính xác — chỉ cần "trông giống tiền" là buộc mask).
  const FIELD_RE = /^\s*([a-z][a-zA-Z0-9]*)\s+(?:Decimal|Float|Int|BigInt)\b/gm;
  const suspects = [];
  let m;
  while ((m = FIELD_RE.exec(body)) !== null) {
    const name = m[1];
    if (/^(commission|min|max|fee|adjustment|payout)/i.test(name)
      || /(Amount|Pct)$/.test(name)) {
      // Whitelist: `trafficMonthly` là Int nhưng KHÔNG phải tiền (số lượt truy cập).
      // 'defaultCurrency' là String, không lọt regex số.
      if (name === 'trafficMonthly') continue;
      suspects.push(name);
    }
  }
  const maskBody = MASK_LIST_MATCH[1];
  const missing = suspects.filter((f) => !new RegExp(`['"]${f}['"]`).test(maskBody));
  assert(
    missing.length === 0,
    `(c-2) mọi field tiền của AffiliateOffer đã có trong MEMBER_MASKED_OFFER_FIELDS (thiếu: ${missing.join(', ') || '—'})`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// §d · import-research-sheet KHÔNG còn nhánh skip-vô-điều-kiện
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) import-research-sheet phân biệt AUTO_A2-1 vs MANUAL');

const importScript = readFileSync(join(ROOT, 'scripts', 'import-research-sheet.mjs'), 'utf8');

// (d-1) PHẢI import PARENT_NOTE từ canonical parent-note.mjs (không chép literal).
assert(
  /from\s+['"]\.\.\/src\/lib\/offers\/parent-note\.mjs['"]/.test(importScript),
  '(d-1) import PARENT_NOTE từ ../src/lib/offers/parent-note.mjs',
);
// (d-2) CẤM khai lại literal PARENT_NOTE = 'auto A2-1 …' trong script.
assert(
  !/const\s+PARENT_NOTE\s*=\s*['"]/.test(importScript),
  '(d-2) KHÔNG khai lại `const PARENT_NOTE = "..."` inline',
);
// (d-3) PHẢI có nhánh phân biệt: `notes === PARENT_NOTE` HOẶC `isAutoParent`.
// Neo tới ranh giới cú pháp — không match chuỗi trong comment.
const DISCRIMINATOR_RE = /(?:existing\.notes\s*===\s*PARENT_NOTE|isAutoParent\s*=\s*existing\.notes)/;
assert(
  DISCRIMINATOR_RE.test(importScript),
  '(d-3) có nhánh `existing.notes === PARENT_NOTE` (phân biệt AUTO vs MANUAL)',
);
// (d-4) Loop body PHẢI có nhánh `toUpdate.push(...)` — không phải skip trần.
assert(
  /toUpdate\.push\s*\(/.test(importScript),
  '(d-4) có nhánh `toUpdate.push(...)` — SKIP-vô-điều-kiện đã gỡ',
);
// (d-5) apply loop PHẢI có `prisma.affiliateOffer.update` (ngoài create).
assert(
  /prisma\.affiliateOffer\.update\s*\(/.test(importScript),
  '(d-5) apply loop có `prisma.affiliateOffer.update(...)`',
);

console.log(`\n▶ done · pass=${pass} · fail=${fail}\n`);
if (fail > 0) process.exit(1);
