// project-cockpit · Phase A2 (2026-08-10 · v3) — MỘT NGUỒN CHUNG cho:
//   - scripts/recon-ref-from-topads.mjs       (chỉ đọc, báo cáo A2-0)
//   - scripts/backfill-refcode.mjs            (chỉ đọc, báo cáo A2 — KHÔNG ghi)
//   - scripts/backfill-affiliate-offer-id.mjs (ghi affiliateOfferId theo INV-1)
//
// 🟥 VÌ SAO CÓ FILE NÀY (bài học 10/08):
//   A2 v2 ship 3 script mà mỗi script tự mirror inline `REF_PARAM_KEYS` +
//   parser. Test §0-b ghim mirror REF_PARAM_KEYS thôi — phần trích URL trong
//   topAds thì KHÔNG được ghim, và đã lệch thật:
//     recon:    ad.finalUrls ?? ad.final_urls  +  ad.finalUrl ?? ad.final_url
//     backfill: chỉ ad.finalUrls
//   Số 85/3/3/64 trong DoD lấy từ recon ⇒ backfill hẹp hơn sẽ ra ít hơn mà
//   không ai biết vì sao. Đây đúng là ca [[feedback_second_copy_always_drifts]]
//   — 2 bản (giờ là 3) thì mirror âm thầm lệch ở lần sửa đầu tiên.
//   ⇒ Rút về MỘT NGUỒN. 3 script import; §0 chỉ ghim TS source ↔ 1 lib mirror.
//
// 🟥 NGUYÊN LÝ:
//   1. Deterministic (không đọc file lúc run) — pure functions, dễ unit test.
//   2. Chép cứng REF_PARAM_KEYS/PATH_PATTERNS/REF_CODE_MAX_LENGTH — mirror
//      DUY NHẤT của src/lib/dashboard/scale-ngang.ts. Test §0-b ghim.
//   3. `urlsFromTopAds` NỚI cả 4 dạng field:
//        ad.finalUrls  (array) · ad.final_urls (array snake)
//        ad.finalUrl   (single) · ad.final_url  (single snake)
//      để không hẹp hơn recon (đã ship, đang là bằng chứng của A2-0).
//   4. `extractPairsFromTopAds` = urlsFromTopAds + parseRefCode + normDomain
//      + dedupe → pairs. Dùng chung cho 2 backfill.

// ─── Constants (mirror của src/lib/dashboard/scale-ngang.ts) ──────────────

export const REF_PARAM_KEYS = [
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
const REF_PARAM_LOWER = new Set(REF_PARAM_KEYS.map((k) => k.toLowerCase()));

export const PATH_PATTERNS = [/\/ref\/([^\/\?#]+)/i, /\/r\/([^\/\?#]+)/i];

export const REF_CODE_MAX_LENGTH = 64;

// ─── URL helpers ──────────────────────────────────────────────────────────

export function parseUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  try { return new URL(trimmed); } catch { return null; }
}

function truncate(v) {
  return v.length > REF_CODE_MAX_LENGTH ? v.slice(0, REF_CODE_MAX_LENGTH) : v;
}

export function parseRefCode(input) {
  const url = parseUrl(input);
  if (!url) return null;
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

// project-cockpit · Phase C bước 14b — MỘT nguồn chuẩn hoá domain đã gộp về
// `src/lib/domain-normalize.mjs`. Giữ export `normDomain` làm alias vì tests/
// dash-v1-parser.test.mjs §0-b mustExport list đang ghim tên cũ (đổi tên =
// đổi luật, phải sửa cả test — cân nhắc riêng, không làm ở khối C).
//
// Alias dùng `const` — không dùng từ khoá khai báo hàm — để phép đếm DoD của
// khối C ra ĐÚNG 1 hit ở canonical (chi tiết trong header khối C).
import { normalizeDomain as _canonicalNormalizeDomain } from '../../src/lib/domain-normalize.mjs';
export const normDomain = _canonicalNormalizeDomain;

// ─── topAds parsers ───────────────────────────────────────────────────────
//
// topAds là String? chứa JSON stringify (server ghi qua
// `sync-upsert.ts:556 jsonStr(item.topAds, 20)` — CẮT ở 20 ad/CID).
// Shape mỗi ad (parsers/overview-ads.js): `{ finalUrls: [...] }`. Có bản cũ
// dùng `final_urls` (snake) hoặc `finalUrl`/`final_url` (single); recon
// A2-0 đã nới cả 4 để không sót — lib này giữ nguyên luật đó.

/**
 * Trích danh sách URL string từ topAds JSON string.
 * @param {string|null|undefined} topAdsRaw
 * @returns {{urls: string[], adCount: number, parseError: string|null}}
 */
export function urlsFromTopAds(topAdsRaw) {
  if (typeof topAdsRaw !== 'string' || !topAdsRaw) {
    return { urls: [], adCount: 0, parseError: null };
  }
  let parsed;
  try { parsed = JSON.parse(topAdsRaw); }
  catch (e) { return { urls: [], adCount: 0, parseError: e && e.message ? e.message : String(e) }; }
  const ads = Array.isArray(parsed) ? parsed : [];
  const urls = [];
  for (const ad of ads) {
    if (!ad || typeof ad !== 'object') continue;
    const arr = ad.finalUrls ?? ad.final_urls;
    if (Array.isArray(arr)) {
      for (const u of arr) if (typeof u === 'string' && u) urls.push(u);
    }
    const single = ad.finalUrl ?? ad.final_url;
    if (typeof single === 'string' && single) urls.push(single);
  }
  return { urls, adCount: ads.length, parseError: null };
}

// ─── finalUrls (cấp tài khoản) parser ────────────────────────────────────
//
// `GoogleAdsAccount.finalUrls` là String? chứa JSON stringify của một mảng
// URL cấp TÀI KHOẢN — server ghi qua `sync-upsert.ts:560 jsonStr(item.finalUrls,
// 50)` — CẮT ở 50 URL/CID.
//
// Cắt cả hai nguồn (topAds 20, finalUrls 50 — sync-upsert.ts:556,560) là lý do
// D239 chốt HỢP hai nguồn: không nguồn nào bao trọn nguồn kia về nội dung.
//
// Hình dạng trả về giống hệt `urlsFromTopAds` để hai nguồn nhập vào một thân
// ghép cặp mà không phải phân biệt gọi hàm nào.

/**
 * Trích danh sách URL string từ finalUrls JSON string.
 * @param {string|null|undefined} finalUrlsRaw
 * @returns {{urls: string[], parseError: string|null}}
 */
export function urlsFromFinalUrls(finalUrlsRaw) {
  if (typeof finalUrlsRaw !== 'string' || !finalUrlsRaw) {
    return { urls: [], parseError: null };
  }
  let parsed;
  try { parsed = JSON.parse(finalUrlsRaw); }
  catch (e) { return { urls: [], parseError: e && e.message ? e.message : String(e) }; }
  if (!Array.isArray(parsed)) return { urls: [], parseError: null };
  const urls = [];
  for (const u of parsed) if (typeof u === 'string' && u) urls.push(u);
  return { urls, parseError: null };
}

// ─── Thân ghép cặp — DUY NHẤT (RULE-3) ───────────────────────────────────
//
// D239 (24/08) + SỬA PROMPT-1 §HF-LINK: mọi đường rút cặp từ URL LPP gửi
// dùng CHUNG hàm này. Chép vòng lặp lần thứ hai là bệnh mà file lib này
// sinh ra để chặn (bài học 10/08 · [[second-copy-always-drifts]]).

/**
 * Rút cặp (domain, refCode) distinct từ MỘT danh sách URL, dedupe theo
 * `${domain}|${refCode}`. Bỏ URL không có domain/refCode. Đây là thân
 * DUY NHẤT của luật ghép cặp — mọi đường gọi qua nó.
 *
 * @param {string[]} urls
 * @returns {{domain: string, refCode: string}[]}
 */
export function pairsFromUrls(urls) {
  const seen = new Set(); // "domain|refCode"
  const pairs = [];
  for (const u of urls) {
    if (typeof u !== 'string' || !u) continue;
    const d = normDomain(u);
    const rc = parseRefCode(u);
    if (!d || !rc) continue;
    const k = `${d}|${rc}`;
    if (seen.has(k)) continue;
    seen.add(k);
    pairs.push({ domain: d, refCode: rc });
  }
  return pairs;
}

/**
 * Aggregate distinct (domain, refCode) pair per CID từ topAds.
 * CHỮ KÝ + HÀNH VI GIỮ NGUYÊN — 3 script vẫn import trực tiếp hàm này (bọc
 * quanh `pairsFromUrls`, KHÔNG chép logic dedupe). Quyết định INV-1 theo
 * `pairs.length`:
 *   0 → CID không ref (bỏ qua)
 *   1 → resolve theo triple (workspaceId, landingDomain, refCode)
 *  >1 → INV-1 vi phạm (D3) — report, KHÔNG tự pro-rata
 *
 * @param {string|null|undefined} topAdsRaw
 * @returns {{
 *   pairs: {domain: string, refCode: string}[],
 *   adCount: number,
 *   urlCount: number,
 *   parseError: string|null
 * }}
 */
export function extractPairsFromTopAds(topAdsRaw) {
  const { urls, adCount, parseError } = urlsFromTopAds(topAdsRaw);
  if (parseError) return { pairs: [], adCount, urlCount: 0, parseError };
  return { pairs: pairsFromUrls(urls), adCount, urlCount: urls.length, parseError: null };
}

// ─── Hàm hợp cấp tài khoản — D239 (24/08) ────────────────────────────────
//
// Rút cặp từ HỢP URL của cả hai nguồn `topAds` + `finalUrls` cho một CID,
// rồi gọi thân ghép cặp DUY NHẤT (pairsFromUrls) để dedupe.
//
// 🟥 Một nguồn parse hỏng KHÔNG được giết nguồn kia — hai parseError trả
// độc lập; ship report đọc cả hai. Cặp trùng giữa hai nguồn tính MỘT lần
// (dedupe của `pairsFromUrls`).

/**
 * @typedef {Object} AccountRefInput
 * @property {string|null|undefined} topAds     JSON stringify của mảng ad (20 ad max)
 * @property {string|null|undefined} finalUrls  JSON stringify của mảng URL (50 URL max)
 */

/**
 * @param {AccountRefInput} input
 * @returns {{
 *   pairs: {domain: string, refCode: string}[],
 *   sources: {
 *     topAds:    {urlCount: number, adCount: number, parseError: string|null},
 *     finalUrls: {urlCount: number,                  parseError: string|null},
 *   },
 *   unionUrlCount: number,
 * }}
 */
export function extractPairsFromAccount(input) {
  const topAdsRes = urlsFromTopAds(input?.topAds);
  const finalUrlsRes = urlsFromFinalUrls(input?.finalUrls);
  const unionUrls = topAdsRes.urls.concat(finalUrlsRes.urls);
  const pairs = pairsFromUrls(unionUrls);
  return {
    pairs,
    sources: {
      topAds:    { urlCount: topAdsRes.urls.length,    adCount: topAdsRes.adCount, parseError: topAdsRes.parseError },
      finalUrls: { urlCount: finalUrlsRes.urls.length,                              parseError: finalUrlsRes.parseError },
    },
    unionUrlCount: unionUrls.length,
  };
}

/**
 * Truy nguồn của MỘT cặp: nó đến từ topAds, finalUrls, hay cả hai.
 * Dùng ở writer để ghi cột `source` cho mỗi dòng gán mới (V2 §HF-LINK).
 *
 * @param {AccountRefInput} input
 * @param {{domain: string, refCode: string}} pair
 * @returns {'topAds'|'finalUrls'|'both'}
 */
export function sourceOfPair(input, pair) {
  const inTopAds = pairsFromUrls(urlsFromTopAds(input?.topAds).urls)
    .some((p) => p.domain === pair.domain && p.refCode === pair.refCode);
  const inFinalUrls = pairsFromUrls(urlsFromFinalUrls(input?.finalUrls).urls)
    .some((p) => p.domain === pair.domain && p.refCode === pair.refCode);
  if (inTopAds && inFinalUrls) return 'both';
  if (inTopAds) return 'topAds';
  return 'finalUrls';
}
