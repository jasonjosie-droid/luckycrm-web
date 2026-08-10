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
// `sync-upsert.ts:545 jsonStr(item.topAds, 20)` — CẮT ở 20 ad/CID).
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

/**
 * Aggregate distinct (domain, refCode) pair per CID từ topAds.
 * Dùng cho 2 backfill — quyết định INV-1 theo `pairs.length`:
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
  const seen = new Set(); // "domain|refCode"
  const pairs = [];
  for (const u of urls) {
    const d = normDomain(u);
    const rc = parseRefCode(u);
    if (!d || !rc) continue;
    const k = `${d}|${rc}`;
    if (seen.has(k)) continue;
    seen.add(k);
    pairs.push({ domain: d, refCode: rc });
  }
  return { pairs, adCount, urlCount: urls.length, parseError: null };
}
