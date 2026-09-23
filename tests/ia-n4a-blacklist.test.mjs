// IA/N4a (2026-08-14) — SOURCE-TRUTH GUARD cho khối Blacklist v1.
//
// 6 bất biến (đọc file thật bằng readFileSync — feedback-test-guard-reads-source):
//
//   (a) src/lib/offers/constants.ts export OFFER_STATUSES chứa 'BLACKLISTED'
//       (whitelist expected values) — chống rơi giá trị lẻ hoặc drop const.
//   (b) PATCH /api/offers/[id] validate qua isOfferStatus IMPORT (không khai
//       lại inline) + yêu cầu reason ≥ BLACKLIST_REASON_MIN_LEN khi transition
//       ACTIVE→BLACKLISTED + gọi dispatchAlertTelegram khi transition đó.
//   (c) src/lib/offers/blacklist-check.ts IMPORT normalizeDomain từ canonical
//       (@/lib/domain-normalize) — CẤM so chuỗi thô, CẤM khai lại inline.
//   (d) 2 route bulk-campaign (parse-site + generate) IMPORT
//       checkBlacklistedDomain(s) từ helper + có nhánh check TRƯỚC khi gọi
//       parseSite/sseResponse (neo vị trí) + trả 409 với offerName+reason.
//   (e) BulkGenerator client giữ nhánh 409 handler (regression: Nt-4 V2 mock đã
//       có, N4a KHÔNG được xoá — client dùng để hiển thị per-row).
//   (f) BlacklistButton tồn tại + được nhúng ở page.tsx (gate showMoney) +
//       dùng constants BLACKLIST_REASON_MIN_LEN import từ canonical.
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

console.log('\n▶ ia/N4a · blacklist v1 source-truth guard');

// ═════════════════════════════════════════════════════════════════════════
// §a · OFFER_STATUSES whitelist
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) constants.ts · OFFER_STATUSES chứa BLACKLISTED');

const constantsPath = join(SRC, 'lib', 'offers', 'constants.ts');
const constantsRaw = readFileSync(constantsPath, 'utf8');
const constantsSrc = stripComments(constantsRaw);

// Regex neo: `export const OFFER_STATUSES = [...] as const;` — extract mảng.
const STATUSES_RE = /export\s+const\s+OFFER_STATUSES\s*=\s*\[([^\]]+)\]\s*as\s+const/;
const m = constantsSrc.match(STATUSES_RE);
assert(!!m, '(a-1) OFFER_STATUSES declared là mảng `as const`');
if (m) {
  const values = Array.from(m[1].matchAll(/['"]([A-Z_]+)['"]/g)).map((x) => x[1]);
  assert(values.includes('BLACKLISTED'), '(a-2) OFFER_STATUSES chứa "BLACKLISTED"');
  // Whitelist expected (đo prod BƯỚC 0 14/08: ACTIVE=38 duy nhất; N4a mở rộng thêm BLACKLISTED).
  const EXPECTED = ['ACTIVE', 'PAUSED', 'DISABLED', 'BLACKLISTED'];
  const extras = values.filter((v) => !EXPECTED.includes(v));
  assert(extras.length === 0, `(a-3) OFFER_STATUSES chỉ chứa whitelist (extra: ${extras.join(',') || 'none'})`);
}
assert(
  /export\s+const\s+BLACKLIST_REASON_MIN_LEN\s*=\s*\d+/.test(constantsSrc),
  '(a-4) BLACKLIST_REASON_MIN_LEN được export',
);
assert(
  /export\s+const\s+BLACKLIST_REASON_MAX_LEN\s*=\s*\d+/.test(constantsSrc),
  '(a-5) BLACKLIST_REASON_MAX_LEN được export',
);

// ═════════════════════════════════════════════════════════════════════════
// §b · PATCH validate + reason + alert dispatch
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) PATCH /api/offers/[id] · isOfferStatus + reason + alert');

const patchRoutePath = join(SRC, 'app', 'api', 'offers', '[id]', 'route.ts');
const patchRouteRaw = readFileSync(patchRoutePath, 'utf8');
const patchRouteSrc = stripComments(patchRouteRaw);

// (b-1) IMPORT isOfferStatus từ canonical constants.
assert(
  /import\s+\{[^}]*\bisOfferStatus\b[^}]*\}\s+from\s+['"]@\/lib\/offers\/constants['"]/.test(patchRouteSrc),
  '(b-1) route IMPORT isOfferStatus từ @/lib/offers/constants',
);
// (b-2) CẤM khai lại inline `function isOfferStatus`.
assert(
  !/function\s+isOfferStatus\s*\(/.test(patchRouteSrc),
  '(b-2) route KHÔNG khai lại `function isOfferStatus` inline',
);
// (b-3) Gọi isOfferStatus TRƯỚC khi assign data.status.
assert(
  /isOfferStatus\s*\(/.test(patchRouteSrc),
  '(b-3) route gọi isOfferStatus() validate status',
);
// (b-4) IMPORT constants reason min/max.
assert(
  /BLACKLIST_REASON_MIN_LEN/.test(patchRouteSrc) && /BLACKLIST_REASON_MAX_LEN/.test(patchRouteSrc),
  '(b-4) route dùng BLACKLIST_REASON_MIN_LEN + MAX_LEN từ constants',
);
// (b-5) Có nhánh transition ACTIVE→BLACKLISTED detect (existing.status !== 'BLACKLISTED').
assert(
  /existing\.status\s*!==\s*['"]BLACKLISTED['"]/.test(patchRouteSrc),
  '(b-5) route detect transition ACTIVE→BLACKLISTED bằng compare existing.status',
);
// (b-6) IMPORT dispatchAlertTelegram từ canonical + gọi khi transition.
assert(
  /import\s+\{[^}]*\bdispatchAlertTelegram\b[^}]*\}\s+from\s+['"]@\/lib\/telegram['"]/.test(patchRouteSrc),
  '(b-6) route IMPORT dispatchAlertTelegram từ @/lib/telegram',
);
assert(
  /dispatchAlertTelegram\s*\(/.test(patchRouteSrc),
  '(b-7) route gọi dispatchAlertTelegram() khi BLACKLIST transition',
);
// (b-8) Type alert = 'OFFER.BLACKLISTED' (neo literal — nếu ai đổi kênh sang
// SECURITY hoặc type khác, guard bắt được).
assert(
  /type\s*:\s*['"]OFFER\.BLACKLISTED['"]/.test(patchRouteSrc),
  '(b-8) alert type = "OFFER.BLACKLISTED"',
);

// ═════════════════════════════════════════════════════════════════════════
// §c · blacklist-check.ts IMPORT normalizeDomain
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) blacklist-check.ts · IMPORT normalizeDomain');

const checkerPath = join(SRC, 'lib', 'offers', 'blacklist-check.ts');
const checkerRaw = readFileSync(checkerPath, 'utf8');
const checkerSrc = stripComments(checkerRaw);

// (c-1) IMPORT normalizeDomain từ canonical (chấp cả `@/lib/domain-normalize`
// lẫn `@/lib/domain-normalize.mjs` — cùng luật NT4 tests/ia-n1a-offers.test.mjs).
assert(
  /import\s+\{[^}]*\bnormalizeDomain\b[^}]*\}\s+from\s+['"]@\/lib\/domain-normalize(?:\.mjs)?['"]/.test(checkerSrc),
  '(c-1) blacklist-check IMPORT normalizeDomain từ @/lib/domain-normalize(.mjs)',
);
// (c-2) CẤM khai lại inline.
assert(
  !/function\s+norm[a-zA-Z]*Domain\s*\(/i.test(checkerSrc),
  '(c-2) blacklist-check KHÔNG khai lại `function normalizeDomain` inline',
);
// (c-3) Gọi normalizeDomain — TỐI THIỂU 2 lần (1 lần input user, 1 lần
// offer.landingDomain trong query result).
const normCalls = (checkerSrc.match(/normalizeDomain\s*\(/g) || []).length;
assert(normCalls >= 2, `(c-3) blacklist-check gọi normalizeDomain ≥ 2 lần (thực: ${normCalls})`);
// (c-4) Export cả 2 flavor: singular + plural (route parse-site dùng singular,
// generate dùng plural).
assert(
  /export\s+async\s+function\s+checkBlacklistedDomain\s*\(/.test(checkerSrc),
  '(c-4a) export checkBlacklistedDomain (singular)',
);
assert(
  /export\s+async\s+function\s+checkBlacklistedDomains\s*\(/.test(checkerSrc),
  '(c-4b) export checkBlacklistedDomains (plural)',
);
// (c-5) D464 (Block 2a): scope theo workspace qua scopeWorkspaceId — KHÔNG còn
// nhánh SYSTEM bypass (elevated scoped như mọi người · resolver đã validate).
assert(
  /scopeWorkspaceId/.test(checkerSrc) && !/isElevated/.test(checkerSrc),
  '(c-5) blacklist-check scope theo workspace · KHÔNG còn SYSTEM bypass (D464)',
);

// ═════════════════════════════════════════════════════════════════════════
// §d · 2 route bulk-campaign wire check + 409
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) bulk-campaign parse-site + generate · wire check + 409');

const parseSiteRoutePath = join(SRC, 'app', 'api', 'bulk-campaign', 'parse-site', 'route.ts');
const generateRoutePath = join(SRC, 'app', 'api', 'bulk-campaign', 'generate', 'route.ts');
const batchRoutePath = join(SRC, 'app', 'api', 'bulk-campaign', 'batch', 'route.ts');
const parseSiteRaw = readFileSync(parseSiteRoutePath, 'utf8');
const generateRaw = readFileSync(generateRoutePath, 'utf8');
const batchRaw = readFileSync(batchRoutePath, 'utf8');
const parseSiteSrc = stripComments(parseSiteRaw);
const generateSrc = stripComments(generateRaw);
const batchSrc = stripComments(batchRaw);

// (d-1) parse-site IMPORT checkBlacklistedDomain.
assert(
  /import\s+\{[^}]*\bcheckBlacklistedDomain\b[^}]*\}\s+from\s+['"]@\/lib\/offers\/blacklist-check['"]/.test(parseSiteSrc),
  '(d-1) parse-site IMPORT checkBlacklistedDomain',
);
// (d-2) generate IMPORT checkBlacklistedDomains.
assert(
  /import\s+\{[^}]*\bcheckBlacklistedDomains\b[^}]*\}\s+from\s+['"]@\/lib\/offers\/blacklist-check['"]/.test(generateSrc),
  '(d-2) generate IMPORT checkBlacklistedDomains',
);
// (d-3) CHECK TRƯỚC parseSite ở parse-site — vị trí trong file.
const parseSiteIdx = parseSiteSrc.indexOf('parseSite(');
const checkIdxParse = parseSiteSrc.indexOf('checkBlacklistedDomain(');
assert(
  checkIdxParse > 0 && parseSiteIdx > 0 && checkIdxParse < parseSiteIdx,
  '(d-3) parse-site gọi checkBlacklistedDomain TRƯỚC parseSite',
);
// (d-4) CHECK TRƯỚC sseResponse ở generate.
const sseIdx = generateSrc.indexOf('sseResponse(');
const checkIdxGen = generateSrc.indexOf('checkBlacklistedDomains(');
assert(
  checkIdxGen > 0 && sseIdx > 0 && checkIdxGen < sseIdx,
  '(d-4) generate gọi checkBlacklistedDomains TRƯỚC sseResponse',
);
// (d-5) Response 409 với offerName + reason + blockedDomains.
const has409ParseSite = /status\s*:\s*409/.test(parseSiteSrc) && /offerName/.test(parseSiteSrc) && /reason/.test(parseSiteSrc);
assert(has409ParseSite, '(d-5a) parse-site trả 409 với offerName + reason');
const has409Generate = /status\s*:\s*409/.test(generateSrc) && /offerName/.test(generateSrc) && /blockedDomains/.test(generateSrc);
assert(has409Generate, '(d-5b) generate trả 409 với offerName + blockedDomains');

// (d-6) batch route bịt CÙNG helper — review 14/08 phát hiện gap Nt-3 defer.
assert(
  /import\s+\{[^}]*\bcheckBlacklistedDomains\b[^}]*\}\s+from\s+['"]@\/lib\/offers\/blacklist-check['"]/.test(batchSrc),
  '(d-6a) batch IMPORT checkBlacklistedDomains',
);
const batchParseSiteIdx = batchSrc.indexOf('parseSite(');
const checkIdxBatch = batchSrc.indexOf('checkBlacklistedDomains(');
assert(
  checkIdxBatch > 0 && batchParseSiteIdx > 0 && checkIdxBatch < batchParseSiteIdx,
  '(d-6b) batch gọi checkBlacklistedDomains TRƯỚC parseSite',
);
const has409Batch = /status\s*:\s*409/.test(batchSrc) && /offerName/.test(batchSrc) && /blockedDomains/.test(batchSrc);
assert(has409Batch, '(d-6c) batch trả 409 với offerName + blockedDomains');

// ═════════════════════════════════════════════════════════════════════════
// §e · BulkGenerator client giữ 409 handler (regression)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (e) BulkGenerator client · giữ 409 handler (regression Nt-4)');

const bulkClientPath = join(SRC, 'app', '(dash)', 'campaigns', 'bulk-generator', 'BulkGenerator.tsx');
const bulkClientRaw = readFileSync(bulkClientPath, 'utf8');
const bulkClientSrc = stripComments(bulkClientRaw);

assert(
  /res\.status\s*===\s*409/.test(bulkClientSrc),
  '(e-1) BulkGenerator có nhánh `res.status === 409`',
);
assert(
  /offerName/.test(bulkClientSrc) && /blockedDomains/.test(bulkClientSrc),
  '(e-2) BulkGenerator đọc `offerName` + `blockedDomains` từ 409 body',
);

// ═════════════════════════════════════════════════════════════════════════
// §f · BlacklistButton tồn tại + được nhúng
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (f) BlacklistButton · component + tích hợp page.tsx');

const btnPath = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'BlacklistButton.tsx');
const btnRaw = readFileSync(btnPath, 'utf8');
const btnSrc = stripComments(btnRaw);

assert(
  /^'use client'/.test(btnRaw) || /^"use client"/.test(btnRaw),
  '(f-1) BlacklistButton là client component (`use client` dòng đầu)',
);
assert(
  /import\s+\{[^}]*\bBLACKLIST_REASON_MIN_LEN\b[^}]*\}\s+from\s+['"]@\/lib\/offers\/constants['"]/.test(btnSrc),
  '(f-2) BlacklistButton IMPORT BLACKLIST_REASON_MIN_LEN từ canonical',
);
assert(
  /fetch\s*\(\s*`\/api\/offers\/\$\{offerId\}`/.test(btnSrc),
  '(f-3) BlacklistButton PATCH /api/offers/${offerId}',
);
// K-AOD-β (2026-09-14 · D398 §STAFF · D429 Q-AOD-06 A) — BlacklistButton
// relocated from page.tsx header cluster to per-STAFF-row in the cockpit
// spec:328 pattern. Anchor re-points to OfferCockpitView.tsx to preserve
// the R3 invariant (canManageOffer gate · NOT showMoney) at its new home.
const detailPagePath = join(SRC, 'app', '(dash)', 'affiliate-offers', '[id]', 'page.tsx');
const detailPageRaw = readFileSync(detailPagePath, 'utf8');
const detailPageSrc = stripComments(detailPageRaw);
const offerViewPath = join(SRC, 'components', 'cockpit', 'OfferCockpitView.tsx');
const offerViewRaw = readFileSync(offerViewPath, 'utf8');
const offerViewSrc = stripComments(offerViewRaw);
assert(
  /import\s+\{[^}]*\bBlacklistButton\b[^}]*\}\s+from\s+['"][^'"]*_components\/BlacklistButton['"]/.test(offerViewSrc),
  '(f-4) OfferCockpitView IMPORTs BlacklistButton từ [id]/_components/BlacklistButton (β relocation · D398 §STAFF)',
);
assert(
  /<BlacklistButton\s/.test(offerViewSrc),
  '(f-5) OfferCockpitView renders <BlacklistButton …/> per STAFF row (spec:328)',
);
// Gate `canManageOffer` around STAFF row action block (`canManageOffer && ( <> ... <BlacklistButton .../> ... </> )`).
assert(
  /canManageOffer\s*(?:&&|\?)[\s\S]{0,400}?<BlacklistButton/.test(offerViewSrc),
  '(f-6) BlacklistButton gate bằng `canManageOffer && <BlacklistButton…>` (β home · STAFF row)',
);
// (f-7) canManageOffer PHẢI declared riêng với showMoney (không alias trực
// tiếp `const canManageOffer = showMoney` để giữ 2 ý định tách rời).
assert(
  /const\s+canManageOffer\s*=/.test(detailPageSrc),
  '(f-7) page.tsx declare `const canManageOffer = …` riêng',
);
assert(
  /const\s+showMoney\s*=/.test(detailPageSrc),
  '(f-8) page.tsx GIỮ `const showMoney = …` riêng (mask MEMBER)',
);

// ═════════════════════════════════════════════════════════════════════════
console.log(`\n${fail === 0 ? '✓' : '✗'} ia/N4a · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
