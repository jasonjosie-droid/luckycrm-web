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

    // ─── §0-b · MÁY NỐI cho mirror trong scripts/ (thêm 2026-08-10) ────────
    // `scripts/backfill-refcode.mjs:33` có bản chép tay REF_PARAM_KEYS. Trước
    // 10/08 bản đó KHÔNG có test nào ghim ⇒ mirror không guard, drift âm thầm.
    // Nó không phải chuyện nội bộ của một script: Dockerfile runner KHÔNG copy
    // `src/` (chỉ .next/public/node_modules/package.json/prisma/scripts), nên
    // TRONG CONTAINER đó là nơi DUY NHẤT còn REF_PARAM_KEYS dạng text —
    // `scripts/recon-ref-from-topads.mjs` đọc chính nó khi chạy trên prod.
    // ⇒ Lệch ở đây = script trinh sát dùng danh sách sai mà không ai biết.
    // Luật: feedback_second_copy_always_drifts — 2 bản thì PHẢI có máy nối.
    const mirrorPath = resolve(__dirname, '..', 'scripts', 'backfill-refcode.mjs');
    let mirrorSrc;
    try { mirrorSrc = readFileSync(mirrorPath, 'utf8'); }
    catch (e) { bad(`§0-b không đọc được ${mirrorPath} — ${e.message}`); }
    if (mirrorSrc) {
      const mm = mirrorSrc.match(/const REF_PARAM_KEYS\s*=\s*\[([\s\S]*?)\];/);
      if (!mm) bad('§0-b không trích được REF_PARAM_KEYS trong scripts/backfill-refcode.mjs');
      else {
        const mirrorKeys = Array.from(mm[1].matchAll(/'([^']+)'/g)).map((x) => x[1]);
        eq(JSON.stringify(mirrorKeys), JSON.stringify(REF_PARAM_KEYS),
           '§0-b scripts/backfill-refcode.mjs REF_PARAM_KEYS khớp source (đúng thứ tự)');
      }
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
