// §HF-LINK · GUARD KHỐI (V4 · D239·D203·D177·D176).
//
// Đọc SOURCE THẬT (readFileSync) cho phần scripts chạm Prisma; import trực
// tiếp lib thuần cho phần hàm ghép cặp — lib là HÀM THUẦN, không I/O, test
// import thẳng khẳng định hành vi.
//
// 7 TEST HÀNH VI (lib) + 3 GUARD ĐỌC SOURCE (script) + 6 ĐỘT BIẾN kèm.
//
// TEST HÀNH VI (lib — 7 câu, tương ứng bảng V4 prompt gốc §HF-LINK):
//   (1) chỉ có `finalUrls` ⇒ ra đúng cặp — ca của 63 CID prod 24/08
//   (2) chỉ có `topAds`    ⇒ ra cặp y như trước khi sửa (không hồi quy)
//   (3) hai nguồn TRÙNG cặp ⇒ dedupe, đếm MỘT
//   (4) hai nguồn KHÁC cặp ⇒ hợp, đếm HAI ⇒ kích hoạt INV-1
//   (5) `finalUrls` JSON hỏng ⇒ parseError nổi, KHÔNG ném, và cặp từ
//       `topAds` VẪN ra
//   (6) `finalUrls` không phải mảng (object/chuỗi/null) ⇒ rỗng, không ném
//   (7) URL không có tham số ref ⇒ không sinh cặp (giữ luật cũ)
//
// GUARD ĐỌC SOURCE (script chạm Prisma — không import được):
//   (8) truy vấn account đọc CẢ topAds VÀ finalUrls (OR)
//   (9) script KHÔNG có đường ghi `affiliateOfferId: null` — neo bất biến
//       "không gỡ liên kết" (§HF-LINK điều dặn 2)
//  (10) hai nhóm báo cáo mới có mặt trong bảng xuất
//       (CONTRADICTS_EXISTING_LINK · DIFFERS_FROM_EXISTING_LINK)
//
// ĐỘT BIẾN (chạy bằng tay, ghi kết quả vào ship report):
//   ⓐ trả truy vấn về `where: { topAds: { not: null } }` ⇒ (8) ĐỎ
//   ⓑ bỏ nguồn `finalUrls` khỏi hàm hợp ⇒ (1) ĐỎ
//   ⓒ bỏ dedupe ⇒ (3) ĐỎ
//   ⓓ cho script ghi `affiliateOfferId: null` ở nhánh mâu thuẫn ⇒ (9) ĐỎ
//   ⓔ ném lỗi khi `finalUrls` hỏng thay vì trả `parseError` ⇒ (5) ĐỎ
//   ⓕ bản gốc chạy nguyên ⇒ toàn bộ XANH

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  extractPairsFromAccount,
  extractPairsFromTopAds,
  urlsFromFinalUrls,
  pairsFromUrls,
} from '../scripts/lib/topads-ref.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, m) { cond ? ok(m) : bad(m); }
function eq(a, b, m) {
  if (a === b) ok(m);
  else { bad(`${m}\n      got: ${JSON.stringify(a)}\n      exp: ${JSON.stringify(b)}`); }
}
function eqJson(a, b, m) { eq(JSON.stringify(a), JSON.stringify(b), m); }

console.log('\n▶ kt/HF-LINK · guard 10 assertion · D239·D203·D177');

// ─── Fixtures ─────────────────────────────────────────────────────────
const topAdsWithFloridaOnly = JSON.stringify([
  { finalUrls: ['https://www.everbee.io/?via=floridaagent'] },
]);
const finalUrlsWithFlorida = JSON.stringify([
  'https://www.everbee.io/?via=floridaagent',
]);
const finalUrlsWithOtherPair = JSON.stringify([
  'https://vozo.ai/?via=DONMCCLISH',
]);

// ─── (1) chỉ có finalUrls ⇒ ra đúng cặp (ca 63 CID prod 24/08) ────────
{
  const r = extractPairsFromAccount({ topAds: null, finalUrls: finalUrlsWithFlorida });
  eq(r.pairs.length, 1, '(1a) finalUrls-only sinh 1 cặp');
  eqJson(r.pairs[0], { domain: 'everbee.io', refCode: 'floridaagent' },
         '(1b) cặp đúng {everbee.io, floridaagent}');
  eq(r.sources.finalUrls.urlCount, 1, '(1c) sources.finalUrls.urlCount=1');
  eq(r.sources.topAds.urlCount, 0, '(1d) sources.topAds.urlCount=0 khi topAds NULL');
}

// ─── (2) chỉ có topAds ⇒ cặp giữ nguyên hành vi bản trước ────────────
{
  const r = extractPairsFromAccount({ topAds: topAdsWithFloridaOnly, finalUrls: null });
  eq(r.pairs.length, 1, '(2a) topAds-only sinh 1 cặp');
  eqJson(r.pairs[0], { domain: 'everbee.io', refCode: 'floridaagent' },
         '(2b) cặp đúng {everbee.io, floridaagent}');
  // extractPairsFromTopAds giữ nguyên chữ ký + hành vi (5 script consumer an toàn)
  const legacy = extractPairsFromTopAds(topAdsWithFloridaOnly);
  eqJson(legacy.pairs, r.pairs,
         '(2c) extractPairsFromTopAds legacy trả cặp GIỐNG hàm hợp khi chỉ có topAds');
}

// ─── (3) hai nguồn TRÙNG cặp ⇒ dedupe, đếm MỘT ───────────────────────
{
  const r = extractPairsFromAccount({
    topAds: topAdsWithFloridaOnly,
    finalUrls: finalUrlsWithFlorida,
  });
  eq(r.pairs.length, 1, '(3a) hai nguồn TRÙNG ⇒ dedupe về 1 cặp');
  eqJson(r.pairs[0], { domain: 'everbee.io', refCode: 'floridaagent' },
         '(3b) cặp trùng giữ nguyên nội dung');
  // union URL vẫn ≥2 (chưa dedupe URL), pairs sau dedupe = 1
  assert(r.unionUrlCount >= 2, '(3c) unionUrlCount đếm URL trước dedupe cặp');
}

// ─── (4) hai nguồn KHÁC cặp ⇒ hợp, đếm HAI ⇒ INV-1 ─────────────────
{
  const r = extractPairsFromAccount({
    topAds: topAdsWithFloridaOnly,
    finalUrls: finalUrlsWithOtherPair,
  });
  eq(r.pairs.length, 2, '(4a) hai nguồn KHÁC ⇒ hợp thành 2 cặp (kích hoạt INV-1)');
  const keys = r.pairs.map((p) => `${p.domain}|${p.refCode}`).sort();
  eqJson(keys, ['everbee.io|floridaagent', 'vozo.ai|DONMCCLISH'],
         '(4b) hai cặp đúng');
}

// ─── (5) finalUrls JSON hỏng ⇒ parseError, KHÔNG ném, topAds vẫn ra ─
{
  let threw = false;
  let r;
  try {
    r = extractPairsFromAccount({
      topAds: topAdsWithFloridaOnly,
      finalUrls: '{not valid json',
    });
  } catch (e) { threw = true; }
  assert(!threw, '(5a) finalUrls JSON hỏng KHÔNG ném');
  assert(r != null, '(5b) trả về object hợp lệ');
  assert(r.sources.finalUrls.parseError != null, '(5c) parseError finalUrls nổi lên');
  eq(r.pairs.length, 1, '(5d) cặp từ topAds VẪN ra');
  eq(r.sources.topAds.parseError, null, '(5e) topAds không hỏng theo');
}

// ─── (6) finalUrls không phải mảng ⇒ rỗng, không ném ────────────────
{
  for (const bad of ['{"a":1}', '"just-a-string"', 'null', '42']) {
    const r = urlsFromFinalUrls(bad);
    eq(r.urls.length, 0, `(6·${bad}) không phải mảng ⇒ urls rỗng`);
    eq(r.parseError, null, `(6·${bad}) không sinh parseError`);
  }
}

// ─── (7) URL không có tham số ref ⇒ không sinh cặp ─────────────────
{
  const urls = ['https://everbee.io/products', 'https://vozo.ai/features'];
  const pairs = pairsFromUrls(urls);
  eq(pairs.length, 0, '(7) URL không có tham số ref ⇒ 0 cặp (giữ luật cũ)');
}

// ─── (8)(9)(10) GUARD ĐỌC SOURCE — script chạm Prisma ──────────────
const scriptSrc = read('scripts/backfill-affiliate-offer-id.mjs');

// (8) truy vấn account đọc CẢ topAds VÀ finalUrls (OR)
{
  // Bước 1: có findMany với OR block
  const findManyMatch = scriptSrc.match(
    /googleAdsAccount\.findMany\s*\(\s*\{[\s\S]{0,400}?where:\s*\{[\s\S]{0,400}?OR:\s*\[([\s\S]{0,400}?)\]/,
  );
  assert(findManyMatch != null,
    '(8a) backfill findMany có `where: { OR: [ ... ] }`');
  if (findManyMatch) {
    const orBody = findManyMatch[1];
    // Bước 2: OR body chứa CẢ hai điều kiện
    assert(/topAds:\s*\{\s*not:\s*null\s*\}/.test(orBody),
      '(8b) OR body chứa `topAds: { not: null }`');
    assert(/finalUrls:\s*\{\s*not:\s*null\s*\}/.test(orBody),
      '(8c) OR body chứa `finalUrls: { not: null }`');
  }
  // Neo bất biến: sau HF-LINK, KHÔNG còn WHERE chỉ đọc topAds NOT NULL
  // ở TẦNG NGOÀI (đường ghi cũ). Đột biến ⓐ đảo về đây ⇒ (8a) ĐỎ vì
  // findMany không còn OR block.
  const onlyTopAdsRe = /findMany\s*\(\s*\{\s*where:\s*\{\s*topAds:\s*\{\s*not:\s*null\s*\}\s*\}\s*,/;
  assert(!onlyTopAdsRe.test(scriptSrc),
    '(8d) backfill KHÔNG còn WHERE chỉ đọc topAds NOT NULL ở tầng ngoài');
}

// (9) script KHÔNG có đường ghi `affiliateOfferId: null` — không gỡ liên kết
{
  const nullSetRe = /affiliateOfferId\s*:\s*null/;
  assert(!nullSetRe.test(scriptSrc),
    '(9) script KHÔNG có `affiliateOfferId: null` — không gỡ liên kết đang có');
}

// (10) hai nhóm báo cáo mới có mặt trong bảng xuất CSV
{
  assert(scriptSrc.includes('CONTRADICTS_EXISTING_LINK'),
    '(10a) script khai `CONTRADICTS_EXISTING_LINK`');
  assert(scriptSrc.includes('DIFFERS_FROM_EXISTING_LINK'),
    '(10b) script khai `DIFFERS_FROM_EXISTING_LINK`');
  // Cả hai phải xuất hiện trong dòng CSV writer (không chỉ trong comment).
  const kindRe = /lines\.push\([^)]*CONTRADICTS_EXISTING_LINK/;
  assert(kindRe.test(scriptSrc),
    '(10c) CONTRADICTS_EXISTING_LINK có mặt trong CSV writer');
  const kindRe2 = /lines\.push\([^)]*DIFFERS_FROM_EXISTING_LINK/;
  assert(kindRe2.test(scriptSrc),
    '(10d) DIFFERS_FROM_EXISTING_LINK có mặt trong CSV writer');
}

// ─── Tổng kết ────────────────────────────────────────────────────────
console.log(`\n▶ ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
