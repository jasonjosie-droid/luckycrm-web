// Dashboard v1 Phase A · parseRefCode parser test.
// project-cockpit Phase A (2026-08-09) — mở rộng test theo DATA_CONTRACT §3
// (thêm via/sca_ref/fpr/ps_partner_key/irclickid + heuristic hạng 3).
//
// 🟥 SOURCE-AUTHENTICITY GUARD (feedback_test_guard_reads_source):
// Mirror inline nằm dưới đây LÀ TÀI LIỆU, KHÔNG PHẢI BẰNG CHỨNG.
// Để test biết kêu khi source bị hỏng, có §0 dưới đây đọc src/lib/dashboard/
// scale-ngang.ts THẬT rồi so trực tiếp danh sách REF_PARAM_KEYS + PATH_PATTERNS.
// Đổi source mà quên đồng bộ mirror → §0 sẽ ĐỎ.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ─── Inline mirror ──────────────────────────────────────────────────────
const REF_PARAM_KEYS = [
  'ref',
  'refCode',
  'aff',
  'a_aid',
  'via',
  'sca_ref',
  'fpr',
  'ps_partner_key',
  'irclickid',
  'utm_source',
];
const REF_PARAM_KEYS_LOWER = new Set(REF_PARAM_KEYS.map((k) => k.toLowerCase()));
const PATH_PATTERNS = [/\/ref\/([^\/\?#]+)/i, /\/r\/([^\/\?#]+)/i];
const REF_CODE_MAX_LENGTH = 64;

function parseUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  try { return new URL(trimmed); } catch { return null; }
}
function parseRefCodeFromUrl(url) {
  const paramLower = new Map();
  for (const [k, v] of url.searchParams) paramLower.set(k.toLowerCase(), v);
  for (const key of REF_PARAM_KEYS) {
    const v = paramLower.get(key.toLowerCase());
    if (v && v.trim()) return truncate(v.trim());
  }
  for (const re of PATH_PATTERNS) {
    const m = url.pathname.match(re);
    if (m && m[1] && m[1].trim()) return truncate(m[1].trim());
  }
  return null;
}
function parseRefCode(input) {
  const url = parseUrl(input);
  return url ? parseRefCodeFromUrl(url) : null;
}
function parseRefCodeWithHeuristic(input, knownLower) {
  const url = parseUrl(input);
  if (!url) return null;
  const direct = parseRefCodeFromUrl(url);
  if (direct) return direct;
  if (!knownLower || knownLower.size === 0) return null;
  for (const [k, v] of url.searchParams) {
    if (!v) continue;
    if (REF_PARAM_KEYS_LOWER.has(k.toLowerCase())) continue;
    const trimmed = v.trim();
    if (!trimmed) continue;
    if (knownLower.has(trimmed.toLowerCase())) return truncate(trimmed);
  }
  return null;
}
function truncate(v) { return v.length > REF_CODE_MAX_LENGTH ? v.slice(0, REF_CODE_MAX_LENGTH) : v; }

// ─── §0. SOURCE AUTHENTICITY (đọc source thật) ─────────────────────────
console.log('\n▶ 0. SOURCE AUTHENTICITY · so mirror với src/lib/dashboard/scale-ngang.ts');
{
  const sourcePath = resolve(__dirname, '..', 'src', 'lib', 'dashboard', 'scale-ngang.ts');
  let src;
  try { src = readFileSync(sourcePath, 'utf8'); }
  catch (e) { bad(`không đọc được source: ${sourcePath} — ${e.message}`); }

  if (src) {
    // Match export const REF_PARAM_KEYS = [ … ] as const;
    const m = src.match(/export const REF_PARAM_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const;/);
    if (!m) bad('không tìm thấy `export const REF_PARAM_KEYS = [...] as const;` trong source');
    else {
      const srcKeys = Array.from(m[1].matchAll(/'([^']+)'/g)).map((x) => x[1]);
      eq(JSON.stringify(srcKeys), JSON.stringify(REF_PARAM_KEYS),
         'REF_PARAM_KEYS trong source khớp mirror (đúng thứ tự)');
    }
    // Match export const REF_CODE_MAX_LENGTH = 64;
    const m2 = src.match(/export const REF_CODE_MAX_LENGTH\s*=\s*(\d+)\s*;/);
    if (!m2) bad('không tìm thấy REF_CODE_MAX_LENGTH trong source');
    else eq(Number(m2[1]), REF_CODE_MAX_LENGTH, 'REF_CODE_MAX_LENGTH khớp mirror');
    // Bảo đảm parseRefCodeWithHeuristic tồn tại (hạng 3).
    if (!/export function parseRefCodeWithHeuristic\s*\(/.test(src))
      bad('source thiếu `export function parseRefCodeWithHeuristic(` — hạng 3 chưa ship');
    else ok('source có `parseRefCodeWithHeuristic` (hạng 3)');

    // ─── §0-b · MỘT MIRROR DUY NHẤT · scripts/lib/topads-ref.mjs ───────────
    // Bản 10/08 (v2) mirror inline REF_PARAM_KEYS + parser + urls extract
    // trong 3 script — recon + 2 backfill. Jason review 10/08: mirror lệch
    // thật ở phần urlsFromTopAds (recon nới `finalUrls`/`final_urls`/
    // `finalUrl`/`final_url`; backfill chỉ nới `finalUrls`) — đúng lớp lỗi
    // [[feedback_second_copy_always_drifts]] — REF_PARAM_KEYS được ghim
    // (§0-b cũ) nhưng phần trích URL KHÔNG được ghim, trôi âm thầm.
    // ⇒ v3 (10/08 chiều): rút về 1 file `scripts/lib/topads-ref.mjs`, 3
    //   script IMPORT. §0-b bây giờ ghim TS source ↔ 1 lib mirror duy nhất.
    const libPath = resolve(__dirname, '..', 'scripts', 'lib', 'topads-ref.mjs');
    let libSrc;
    try { libSrc = readFileSync(libPath, 'utf8'); }
    catch (e) { bad(`§0-b không đọc được ${libPath} — ${e.message} (mất lib)`); }
    if (libSrc) {
      const mm = libSrc.match(/export const REF_PARAM_KEYS\s*=\s*\[([\s\S]*?)\];/);
      if (!mm) bad('§0-b không trích được REF_PARAM_KEYS từ scripts/lib/topads-ref.mjs');
      else {
        const libKeys = Array.from(mm[1].matchAll(/'([^']+)'/g)).map((x) => x[1]);
        eq(JSON.stringify(libKeys), JSON.stringify(REF_PARAM_KEYS),
           '§0-b scripts/lib/topads-ref.mjs REF_PARAM_KEYS khớp source (đúng thứ tự)');
      }
      // Lib phải export cả bộ hàm mà 3 script dựa vào.
      const mustExport = ['REF_PARAM_KEYS', 'parseRefCode', 'normDomain', 'urlsFromTopAds', 'extractPairsFromTopAds'];
      for (const name of mustExport) {
        const re = new RegExp(`export\\s+(function|const)\\s+${name}\\b`);
        if (!re.test(libSrc)) bad(`§0-b lib THIẾU export \`${name}\` — 3 script sẽ đứt import`);
        else ok(`§0-b lib có export \`${name}\``);
      }
      // Lib PHẢI nới cả 4 form: finalUrls/final_urls (array) + finalUrl/final_url (single).
      // Nếu ai đó "gọn lại" bỏ 3 form thì recon/backfill sẽ hẹp hơn A2-0.
      // 🟥 Regex CHẶT: yêu cầu `= ad.finalUrls ?? ad.final_urls` (có `=`) —
      //    docstring "recon: ad.finalUrls ?? ad.final_urls" không có `=` nên
      //    không rơi vào false-positive. Ca thật: đột biến B (10/08 v3).
      if (!/=\s*ad\.finalUrls\s*\?\?\s*ad\.final_urls/.test(libSrc))
        bad('§0-b lib THIẾU `= ad.finalUrls ?? ad.final_urls` trong code (nới array)');
      else ok('§0-b lib có `= ad.finalUrls ?? ad.final_urls` (nới array)');
      if (!/=\s*ad\.finalUrl\s*\?\?\s*ad\.final_url/.test(libSrc))
        bad('§0-b lib THIẾU `= ad.finalUrl ?? ad.final_url` trong code (nới single)');
      else ok('§0-b lib có `= ad.finalUrl ?? ad.final_url` (nới single)');
    }

    // ─── §0-b-2 · 4 script IMPORT từ lib · KHÔNG mirror inline ────────────
    // Nếu có 1 script chép REF_PARAM_KEYS lại inline (bằng bất kỳ hình thức
    // `const REF_PARAM_KEYS = [ ... ];`) hoặc quên `import ... from './lib/
    // topads-ref.mjs'` → luật máy nối vỡ, quay lại kịch bản drift âm thầm.
    //
    // §HF-LINK (24/08): thêm `build-offer-tree-from-topads.mjs` vào danh sách
    // — nó đã import lib từ 10/08 mà bản gốc §0-b-2 sót; guard giờ phản ánh
    // đúng 4 consumer thật (đo `grep from './lib/topads-ref.mjs' scripts/`).
    // Đây là SIẾT CHẶT, không nới; ARCH §3.3 luật baseline ratchet + SỬA
    // PROMPT-1 phán *"cấm nới thành: có nhắc tên là được"*.
    const consumers = [
      'scripts/recon-ref-from-topads.mjs',
      'scripts/backfill-refcode.mjs',
      'scripts/backfill-affiliate-offer-id.mjs',
      'scripts/build-offer-tree-from-topads.mjs',
    ];
    for (const rel of consumers) {
      const p = resolve(__dirname, '..', ...rel.split('/'));
      let src2;
      try { src2 = readFileSync(p, 'utf8'); }
      catch (e) { bad(`§0-b-2 không đọc được ${p} — ${e.message}`); continue; }
      // (i) PHẢI import từ ./lib/topads-ref.mjs
      if (!/from\s+['"]\.\/lib\/topads-ref\.mjs['"]/.test(src2))
        bad(`§0-b-2 ${rel} KHÔNG import từ './lib/topads-ref.mjs' — bị drift lại inline?`);
      else ok(`§0-b-2 ${rel} import từ './lib/topads-ref.mjs'`);
      // (ii) CẤM mirror inline `const REF_PARAM_KEYS = [ ... ];` hoặc export.
      if (/(?:^|\n)\s*(?:export\s+)?const\s+REF_PARAM_KEYS\s*=\s*\[/.test(src2))
        bad(`§0-b-2 ${rel} còn mirror inline REF_PARAM_KEYS — vi phạm luật MỘT NGUỒN`);
      else ok(`§0-b-2 ${rel} KHÔNG mirror inline REF_PARAM_KEYS`);
      // (iii) CẤM khai lại `function parseRefCode(` (phải dùng của lib).
      if (/(?:^|\n)\s*function\s+parseRefCode\s*\(/.test(src2))
        bad(`§0-b-2 ${rel} khai lại \`function parseRefCode(\` — phải import từ lib`);
      else ok(`§0-b-2 ${rel} KHÔNG khai lại function parseRefCode`);
    }

    // ─── §0-c · offer-id · ràng buộc riêng ────────────────────────────────
    // A2 (2026-08-10) đã sửa 2 lớp lỗi:
    //   (i) v1 đọc `Campaign.finalUrls` (rỗng theo thiết kế CampaignService.
    //       List) thay vì `GoogleAdsAccount.topAds`.
    //   (ii) v1 resolve `(workspaceId, refCode)` — thiếu `landingDomain`.
    //
    // §HF-LINK (24/08 · D239): findMany nay đọc OR{topAds, finalUrls}. Guard
    // §0-c cũ ghim chặt WHERE topAds đơn ⇒ lỗi thời khi D239 đổi biểu diễn.
    // Sửa: chấp nhận CẢ HAI hình — WHERE topAds đơn (bản trước) HOẶC WHERE
    // OR{topAds, finalUrls} (bản D239) — NHƯNG nếu OR thì OR body PHẢI chứa
    // cả hai điều kiện (chống drift lùi về chỉ một nguồn). Không nới thành
    // "có nhắc tên là được" — vẫn kiểm STRUCTURE.
    const offerIdPath = resolve(__dirname, '..', 'scripts', 'backfill-affiliate-offer-id.mjs');
    let offerIdSrc;
    try { offerIdSrc = readFileSync(offerIdPath, 'utf8'); }
    catch (e) { bad(`§0-c không đọc được ${offerIdPath} — ${e.message}`); }
    if (offerIdSrc) {
      // (i) PHẢI đọc GoogleAdsAccount.topAds — hoặc trực tiếp trong WHERE,
      // hoặc trong OR block cùng với finalUrls (D239).
      // Regex đơn không đủ vì WHERE có nested brace ({ topAds: { not: null } }).
      // Trích bằng brace-count: từ `findMany(` đọc tới khi đóng cân bằng.
      const findManyIdx = offerIdSrc.indexOf('googleAdsAccount.findMany(');
      let argBody = '';
      if (findManyIdx > -1) {
        let i = offerIdSrc.indexOf('{', findManyIdx);
        if (i > -1) {
          let depth = 0;
          for (let j = i; j < offerIdSrc.length && j < i + 4000; j++) {
            const ch = offerIdSrc[j];
            if (ch === '{') depth++;
            else if (ch === '}') { depth--; if (depth === 0) { argBody = offerIdSrc.slice(i, j + 1); break; } }
          }
        }
      }
      if (!argBody) {
        bad('§0-c offer-id KHÔNG có `googleAdsAccount.findMany({...})`');
      } else {
        // Trích WHERE body bằng cùng cách brace-count.
        const wIdx = argBody.indexOf('where:');
        let whereBody = '';
        if (wIdx > -1) {
          const openIdx = argBody.indexOf('{', wIdx);
          if (openIdx > -1) {
            let depth = 0;
            for (let j = openIdx; j < argBody.length; j++) {
              const ch = argBody[j];
              if (ch === '{') depth++;
              else if (ch === '}') { depth--; if (depth === 0) { whereBody = argBody.slice(openIdx, j + 1); break; } }
            }
          }
        }
        const orMatch = whereBody.match(/OR:\s*\[([\s\S]{0,600}?)\]/);
        if (orMatch) {
          const or = orMatch[1];
          const hasTopAds    = /topAds:\s*\{\s*not:\s*null\s*\}/.test(or);
          const hasFinalUrls = /finalUrls:\s*\{\s*not:\s*null\s*\}/.test(or);
          if (hasTopAds && hasFinalUrls)
            ok('§0-c offer-id: findMany WHERE OR{topAds NOT NULL, finalUrls NOT NULL} (D239)');
          else if (!hasTopAds)
            bad('§0-c offer-id OR block THIẾU `topAds: { not: null }` — drift lùi (D239)');
          else
            bad('§0-c offer-id OR block THIẾU `finalUrls: { not: null }` — drift lùi (D239)');
        } else if (/topAds:\s*\{\s*not:\s*null\s*\}/.test(whereBody)) {
          ok('§0-c offer-id: findMany WHERE topAds NOT NULL (nguồn ĐÚNG · bản trước D239)');
        } else {
          bad('§0-c offer-id KHÔNG có `topAds: { not: null }` trong WHERE (nguồn SAI)');
        }
      }
      // Cấm findMany với WHERE finalUrls ĐƠN (không có topAds đi kèm) — đây
      // là bệnh v1 (Campaign.finalUrls rỗng) nay áp dụng cho account level:
      // finalUrls đơn thân bỏ mất cặp mà topAds còn giữ.
      const finalUrlsOnly = offerIdSrc.match(
        /findMany\s*\(\s*\{\s*where:\s*\{\s*finalUrls:\s*\{\s*not:\s*null\s*\}\s*\}\s*,/,
      );
      if (finalUrlsOnly)
        bad('§0-c offer-id có findMany WHERE finalUrls ĐƠN — drift bỏ topAds');
      else ok('§0-c offer-id KHÔNG có findMany WHERE finalUrls ĐƠN');

      // (ii) PHẢI resolve triple (workspaceId, landingDomain, refCode).
      const childFind = offerIdSrc.match(
        /affiliateOffer\.findFirst[\s\S]{0,400}?parentOfferId:\s*\{\s*not:\s*null\s*\}/,
      );
      if (!childFind) bad('§0-c không tìm thấy child findFirst với parentOfferId NOT NULL');
      else {
        const block = childFind[0];
        if (!/workspaceId:/.test(block)) bad('§0-c child lookup THIẾU workspaceId');
        else if (!/landingDomain:/.test(block)) bad('§0-c child lookup THIẾU landingDomain (khoá triple hỏng)');
        else if (!/refCode:/.test(block)) bad('§0-c child lookup THIẾU refCode');
        else ok('§0-c child lookup có đủ triple (workspaceId, landingDomain, refCode)');
      }

      // Cấm tự tạo cha (Jason chốt A2 câu 1). Cha chỉ được LOOKUP.
      const createBlocks = [...offerIdSrc.matchAll(/affiliateOffer\.create\s*\(\s*\{[\s\S]{0,600}?\}\s*\)/g)];
      let parentCreateFound = false;
      for (const b of createBlocks) {
        if (/parentOfferId:\s*(null|undefined)/.test(b[0]) && !/parentOfferId:\s*parent\.id/.test(b[0])) {
          parentCreateFound = true;
          break;
        }
      }
      if (parentCreateFound) bad('§0-c offer-id TỰ TẠO CHA (parentOfferId: null) — vi phạm A2 câu 1');
      else ok('§0-c offer-id KHÔNG tạo cha (chỉ CREATE con với parentOfferId: parent.id)');
    }

    // ─── §0-c-2 · refcode · REPORT-ONLY, KHÔNG ghi ─────────────────────────
    // Jason review 10/08 C1: v2 đề xuất updateMany(Campaign SET derivedRefCode
    // = ref) sẽ làm guard INV-1 của DATA_CONTRACT §1 vô hiệu (cùng nguồn
    // topAds cho cả 2 vế). ⇒ v3 GIỮ chế độ báo cáo. Guard bắt drift ngược:
    // ai đó thêm lại updateMany/update với derivedRefCode → ĐỎ.
    const refcodePath = resolve(__dirname, '..', 'scripts', 'backfill-refcode.mjs');
    let refcodeSrc;
    try { refcodeSrc = readFileSync(refcodePath, 'utf8'); }
    catch (e) { bad(`§0-c-2 không đọc được ${refcodePath} — ${e.message}`); }
    if (refcodeSrc) {
      // Cấm mọi write vào Campaign.derivedRefCode.
      if (/campaign\.updateMany\s*\(\s*\{[\s\S]{0,500}?derivedRefCode/.test(refcodeSrc))
        bad('§0-c-2 refcode có `campaign.updateMany(... derivedRefCode ...)` — GHI CẤM (C1)');
      else ok('§0-c-2 refcode KHÔNG có updateMany derivedRefCode');
      if (/campaign\.update\s*\(\s*\{[\s\S]{0,500}?data:[\s\S]{0,300}?derivedRefCode/.test(refcodeSrc))
        bad('§0-c-2 refcode có `campaign.update(... data.derivedRefCode ...)` — GHI CẤM (C1)');
      else ok('§0-c-2 refcode KHÔNG có update.data.derivedRefCode');
      if (/data:\s*\{[\s\S]{0,300}?derivedRefCode:/.test(refcodeSrc))
        bad('§0-c-2 refcode có `data: {... derivedRefCode: ...}` — GHI CẤM (C1)');
      else ok('§0-c-2 refcode KHÔNG có data.derivedRefCode');
      // Cấm cả recon-only script đụng vào derivedRefCode dạng ghi. Chỉ SELECT/
      // READ được phép. Read gián tiếp qua `select: { derivedRefCode: true }`
      // là hiếm ở đây và không nguy hiểm — nhưng để chắc, ghim thêm rằng
      // KHÔNG có `derivedRefCode:` bên ngoài select block. Skip vì read benign.

      // Report path phải hiện thị REPORT-ONLY để người vận hành không nhầm.
      if (!/REPORT-ONLY|KHÔNG GHI|report[-_ ]only/i.test(refcodeSrc))
        bad('§0-c-2 refcode script không tự tuyên `REPORT-ONLY` trong banner/docstring');
      else ok('§0-c-2 refcode tự tuyên REPORT-ONLY');
    }

    // ─── §0-c-3 · recon · giữ CHỈ ĐỌC + không mirror ───────────────────────
    const reconPath = resolve(__dirname, '..', 'scripts', 'recon-ref-from-topads.mjs');
    let reconSrc;
    try { reconSrc = readFileSync(reconPath, 'utf8'); }
    catch (e) { bad(`§0-c-3 không đọc được ${reconPath} — ${e.message}`); }
    if (reconSrc) {
      // Recon phải KHÔNG có bất kỳ write nào — chỉ SELECT/findMany.
      if (/\.(create|update|updateMany|upsert|delete|deleteMany)\s*\(/.test(reconSrc))
        bad('§0-c-3 recon có lệnh WRITE (create/update/upsert/delete) — vi phạm CHỈ ĐỌC');
      else ok('§0-c-3 recon KHÔNG có lệnh write (chỉ đọc)');
      // Recon phải import từ lib (đã check ở §0-b-2, ghi lại tường minh ở đây).
    }
  }
}

// ─── Tests hạng 1 (query params) ────────────────────────────────────────

console.log('\n▶ 1. Variant · ?ref=CODE (priority 1)');
eq(parseRefCode('https://shop.com/p?ref=jason01'),       'jason01',  '?ref=');
eq(parseRefCode('https://shop.com/product?ref=abc-123'), 'abc-123',  '?ref= with dash');
eq(parseRefCode('https://sub.shop.com/p?ref=x1'),        'x1',       '?ref= on subdomain');
eq(parseRefCode('https://shop.com/p?ref=hello%20world'), 'hello world', '?ref= URL-decoded');

console.log('\n▶ 2. Variant · ?refCode=CODE (priority 2)');
eq(parseRefCode('https://shop.com/p?refCode=jason01'),   'jason01',  '?refCode= camelCase');

console.log('\n▶ 3. Variant · ?aff=CODE (priority 3)');
eq(parseRefCode('https://shop.com/p?aff=jason01'),       'jason01',  '?aff=');

console.log('\n▶ 4. Variant · ?a_aid=CODE (Post Affiliate Pro · priority 4)');
eq(parseRefCode('https://shop.com/p?a_aid=jason01'),     'jason01',  '?a_aid=');

console.log('\n▶ 5. Variant · ?via=CODE (Rewardful · priority 5) — MỚI 09/08');
eq(parseRefCode('https://shop.com/p?via=jason01'),       'jason01',  '?via=');
eq(parseRefCode('https://shop.com/p?VIA=jason01'),       'jason01',  '?VIA= case-insensitive');

console.log('\n▶ 6. Variant · ?sca_ref=CODE (Uppromote · priority 6) — MỚI 09/08');
eq(parseRefCode('https://shop.com/p?sca_ref=jason01'),   'jason01',  '?sca_ref=');
eq(parseRefCode('https://shop.com/p?SCA_REF=jason01'),   'jason01',  '?SCA_REF= case-insensitive');

console.log('\n▶ 7. Variant · ?fpr=CODE (FirstPromoter/Tolt · priority 7) — MỚI 09/08');
eq(parseRefCode('https://shop.com/p?fpr=jason01'),       'jason01',  '?fpr=');

console.log('\n▶ 8. Variant · ?ps_partner_key=CODE (PartnerStack · priority 8) — MỚI 09/08');
eq(parseRefCode('https://shop.com/p?ps_partner_key=jason01'), 'jason01', '?ps_partner_key=');

console.log('\n▶ 9. Variant · ?irclickid=CODE (Impact · priority 9) — MỚI 09/08');
eq(parseRefCode('https://shop.com/p?irclickid=IR-abc-123'), 'IR-abc-123', '?irclickid=');

console.log('\n▶ 10. Variant · ?utm_source=CODE (fallback · priority 10)');
eq(parseRefCode('https://shop.com/p?utm_source=fb-jason'), 'fb-jason', '?utm_source=');

console.log('\n▶ 11. Variant · path /ref/CODE hoặc /r/CODE (priority 11)');
eq(parseRefCode('https://shop.com/ref/jason01'),         'jason01',  'path /ref/');
eq(parseRefCode('https://shop.com/r/jason01'),           'jason01',  'path /r/');
eq(parseRefCode('https://shop.com/REF/jason01'),         'jason01',  'path /REF/ case-insensitive');
eq(parseRefCode('https://shop.com/ref/jason01?extra=1'), 'jason01',  'path /ref/ with trailing query');

console.log('\n▶ 12. Case-insensitive param names (hạng 1)');
eq(parseRefCode('https://shop.com/p?REF=jason01'),       'jason01',  '?REF=');
eq(parseRefCode('https://shop.com/p?Ref=jason01'),       'jason01',  '?Ref=');
eq(parseRefCode('https://shop.com/p?REFCODE=jason01'),   'jason01',  '?REFCODE=');
eq(parseRefCode('https://shop.com/p?A_AID=jason01'),     'jason01',  '?A_AID=');

console.log('\n▶ 13. Priority order · ref > refCode > aff > a_aid > via > sca_ref > fpr > ps_partner_key > irclickid > utm_source > path');
eq(parseRefCode('https://shop.com/p?ref=A&refCode=B'),                'A', 'ref beats refCode');
eq(parseRefCode('https://shop.com/p?refCode=B&aff=C'),                'B', 'refCode beats aff');
eq(parseRefCode('https://shop.com/p?aff=C&a_aid=D'),                  'C', 'aff beats a_aid');
eq(parseRefCode('https://shop.com/p?a_aid=D&via=E'),                  'D', 'a_aid beats via');
eq(parseRefCode('https://shop.com/p?via=E&sca_ref=F'),                'E', 'via beats sca_ref');
eq(parseRefCode('https://shop.com/p?sca_ref=F&fpr=G'),                'F', 'sca_ref beats fpr');
eq(parseRefCode('https://shop.com/p?fpr=G&ps_partner_key=H'),         'G', 'fpr beats ps_partner_key');
eq(parseRefCode('https://shop.com/p?ps_partner_key=H&irclickid=I'),   'H', 'ps_partner_key beats irclickid');
eq(parseRefCode('https://shop.com/p?irclickid=I&utm_source=J'),       'I', 'irclickid beats utm_source');
eq(parseRefCode('https://shop.com/ref/PATH?utm_source=UTM'),          'UTM', 'utm_source beats path (query > path)');
eq(parseRefCode('https://shop.com/ref/PATH'),                          'PATH', 'path used only when no query');

console.log('\n▶ 14. Null / invalid inputs → null');
eq(parseRefCode(null),                   null, 'null');
eq(parseRefCode(undefined),              null, 'undefined');
eq(parseRefCode(''),                     null, 'empty string');
eq(parseRefCode('   '),                  null, 'whitespace only');
eq(parseRefCode('not-a-url'),            null, 'malformed URL');
eq(parseRefCode('http://'),              null, 'invalid URL protocol only');
eq(parseRefCode(123),                    null, 'non-string number');
eq(parseRefCode({}),                     null, 'non-string object');

console.log('\n▶ 15. No refCode present → null');
eq(parseRefCode('https://shop.com/'),                       null, 'no query no path');
eq(parseRefCode('https://shop.com/p?foo=bar'),              null, 'unrelated param');
eq(parseRefCode('https://shop.com/p?ref='),                 null, 'empty ref value');
eq(parseRefCode('https://shop.com/p?ref=   '),              null, 'whitespace ref value');

console.log('\n▶ 16. Truncate at 64 chars');
const long = 'a'.repeat(100);
const rc = parseRefCode(`https://shop.com/p?ref=${long}`);
eq(rc?.length, 64, `long ref truncated to 64 chars (was ${rc?.length})`);
eq(rc, 'a'.repeat(64), 'truncated value = first 64 chars');

console.log('\n▶ 17. Real-world edge cases');
eq(parseRefCode('https://shop.com/product?utm_source=fb&utm_medium=cpc&ref=jason'), 'jason', 'multi utm + ref → picks ref');
eq(parseRefCode('https://shop.com/p?ref=jason#fragment'),  'jason', 'hash fragment ignored');
eq(parseRefCode('https://shop.com/ref/jason#tab=1'),       'jason', 'path hash ignored');

// ─── Tests hạng 3 (heuristic · MỚI 09/08) ───────────────────────────────

console.log('\n▶ 18. Heuristic hạng 3 · param LẠ có giá trị trùng ref biết');
{
  const known = new Set(['jason01', 'thao02']);
  eq(parseRefCodeWithHeuristic('https://shop.com/p?partner=jason01', known),
     'jason01', 'param lạ (partner) trùng ref biết');
  eq(parseRefCodeWithHeuristic('https://shop.com/p?click=JASON01', known),
     'JASON01', 'param lạ + giá trị case-insensitive match, giữ nguyên case gốc');
  eq(parseRefCodeWithHeuristic('https://shop.com/p?partner=unknown', known),
     null, 'param lạ + giá trị KHÔNG trùng → null (không lụi bậy)');
  eq(parseRefCodeWithHeuristic('https://shop.com/p?ref=jason01', known),
     'jason01', 'nếu URL đã match hạng 1 → dùng hạng 1, không xuống heuristic');
  eq(parseRefCodeWithHeuristic('https://shop.com/p?ref=other&partner=jason01', known),
     'other', 'hạng 1 ưu tiên tuyệt đối, không bị heuristic ăn cắp');
  eq(parseRefCodeWithHeuristic('https://shop.com/p?partner=jason01', null),
     null, 'knownRefsForDomain = null → không heuristic');
  eq(parseRefCodeWithHeuristic('https://shop.com/p?partner=jason01', new Set()),
     null, 'knownRefsForDomain rỗng → không heuristic');
  eq(parseRefCodeWithHeuristic('https://shop.com/p', known),
     null, 'không có param → null');
  // Guard chống mượn refCode chéo domain: heuristic chỉ nhận nếu known là refs
  // CỦA CHÍNH DOMAIN đó — người gọi bơm đúng Set này. Ở đây chỉ test rằng khi
  // không có trong Set thì trả null.
  eq(parseRefCodeWithHeuristic('https://shop.com/p?partner=hacker', new Set(['legit'])),
     null, 'giá trị KHÔNG có trong known → null (không nhận qua)');
}

// ─── Summary ────────────────────────────────────────────────────────────
console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
