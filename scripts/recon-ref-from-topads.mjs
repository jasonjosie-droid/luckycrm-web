// project-cockpit · A2-0 · TRINH SÁT refCode từ GoogleAdsAccount.topAds
// ═══════════════════════════════════════════════════════════════════════════
// 🟥 CHỈ ĐỌC. Script này KHÔNG có một lệnh ghi nào — không update, không create,
//    không writeFile. Chạy bao nhiêu lần cũng không đổi dữ liệu.
//
// VÌ SAO CÓ SCRIPT NÀY (đo prod 2026-08-10):
//   Campaign.finalUrls              85/85  = "[]"        ← CampaignService.List không trả URL
//   GoogleAdsAccount.uniqueDomains  0/155  có nội dung   ← suy ra từ finalUrls rỗng, cùng gốc
//   GoogleAdsAccount.topAds         91/155 có nội dung
//                                   88/155 chứa tham số ref   ← URL THẬT Ở ĐÂY
//   Mẫu: "finalUrls": ["https://www.everbee.io/?via=floridaagent"]
//   ⇒ `backfill-refcode.mjs` đang đọc NHẦM CỘT (Campaign.finalUrls).
//   ⇒ INV-1 = "1 CID phục vụ đúng 1 refCode"; topAds vốn theo TỪNG CID nên nối
//     thẳng CID → ref được, không cần đi vòng qua Campaign.derivedRefCode.
//
// MỤC ĐÍCH: trả lời 2 câu TRƯỚC khi viết bất kỳ script ghi nào —
//   1. INV-1 có đứng vững trên dữ liệu THẬT không? (lần backfill trước "0 vi phạm"
//      là trên tập RỖNG — 0 CID có refCode — nên không chứng minh được gì)
//   2. Có những cặp (domain, refCode) nào? → đối chiếu cột U "Link Ref" của sheet.
//
// 🟥 GIỚI HẠN PHẢI ĐỌC CÙNG KẾT QUẢ:
//   `sync-upsert.ts:545` ghi `topAds: jsonStr(item.topAds, 20)` ⇒ CẮT Ở 20 AD/CID.
//   INV-1 ở đây được kiểm trên mẫu ≤20 ad, KHÔNG phải toàn bộ ad của CID.
//   Một CID chạy 50 ad với 2 ref khác nhau CÓ THỂ LỌT nếu 20 ad đầu cùng ref.
//   ⇒ "0 vi phạm" ở script này = "không thấy vi phạm trong mẫu", không phải
//     "chắc chắn không có vi phạm".
//
// CHẠY:
//   docker exec luckycrm_web node scripts/recon-ref-from-topads.mjs
//   docker exec luckycrm_web node scripts/recon-ref-from-topads.mjs --all   (in cả CID không ref)
// ═══════════════════════════════════════════════════════════════════════════

import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();
const args = process.argv.slice(2);
const SHOW_ALL = args.includes('--all');

// ─── REF_PARAM_KEYS đọc từ FILE lúc chạy — KHÔNG chép tay ───────────────────
// Script này CỐ Ý không có bản chép tay của REF_PARAM_KEYS (luật
// feedback_second_copy_always_drifts). Nó đọc từ file thật, theo thứ tự ưu tiên:
//
//   1. src/lib/dashboard/scale-ngang.ts   ← nguồn CHUẨN (chạy local / builder)
//   2. scripts/backfill-refcode.mjs       ← mirror sẵn có (chạy TRONG CONTAINER)
//
// 🟥 Vì sao cần bậc 2: Dockerfile runner KHÔNG copy `src/` (chỉ .next, public,
//    node_modules, package.json, prisma, scripts, next.config.mjs — dòng 36-42).
//    Trong container, nơi DUY NHẤT còn REF_PARAM_KEYS dạng text là mirror ở
//    backfill-refcode.mjs:33.
// 🟥 Mirror đó được GHIM vào TS source bởi tests/dash-v1-parser.test.mjs §0-b
//    (thêm 2026-08-10 cùng lúc với script này). Lệch ⇒ CI ĐỎ. Đó là "máy nối"
//    mà luật đòi khi buộc phải có 2 bản.
// Không đọc được cả hai ⇒ DỪNG, KHÔNG đoán.
function loadRefParamKeys() {
  const candidates = [
    {
      path: resolve(__dirname, '..', 'src', 'lib', 'dashboard', 'scale-ngang.ts'),
      re: /export const REF_PARAM_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const;/,
      label: 'TS source · src/lib/dashboard/scale-ngang.ts',
    },
    {
      path: resolve(__dirname, 'backfill-refcode.mjs'),
      re: /const REF_PARAM_KEYS\s*=\s*\[([\s\S]*?)\];/,
      label: 'mirror · scripts/backfill-refcode.mjs (container không có src/)',
    },
  ];

  const tried = [];
  for (const c of candidates) {
    let txt;
    try {
      txt = readFileSync(c.path, 'utf8');
    } catch {
      tried.push(`${c.path} — không đọc được`);
      continue;
    }
    const m = txt.match(c.re);
    if (!m) {
      tried.push(`${c.path} — đọc được nhưng KHÔNG trích được REF_PARAM_KEYS (file đổi hình dạng)`);
      continue;
    }
    const keys = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    if (keys.length === 0) {
      tried.push(`${c.path} — trích ra RỖNG`);
      continue;
    }
    return { keys, from: c.label };
  }

  console.error('\n🟥 KHÔNG lấy được REF_PARAM_KEYS từ bất kỳ nguồn nào.');
  for (const t of tried) console.error(`   · ${t}`);
  console.error('   Script này CỐ Ý không có bản chép tay ⇒ DỪNG, không đoán.\n');
  throw new Error('REF_PARAM_KEYS unavailable');
}

const { keys: REF_PARAM_KEYS, from: REF_KEYS_SOURCE } = loadRefParamKeys();
const REF_PARAM_LOWER = new Set(REF_PARAM_KEYS.map((k) => k.toLowerCase()));

// Path patterns — pinned bởi tests/dash-v1-parser.test.mjs §0 (cùng nội dung
// với scale-ngang.ts PATH_PATTERNS). Chỉ 2 mẫu, ít drift hơn danh sách param.
const PATH_PATTERNS = [/\/ref\/([^/?#]+)/i, /\/r\/([^/?#]+)/i];
const REF_CODE_MAX = 64;

function cleanRef(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s || s.length > REF_CODE_MAX) return null;
  return s;
}

function parseRefCodeFromUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return null;
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  for (const [k, v] of u.searchParams.entries()) {
    if (REF_PARAM_LOWER.has(k.toLowerCase())) {
      const rc = cleanRef(v);
      if (rc) return rc;
    }
  }
  for (const re of PATH_PATTERNS) {
    const m = u.pathname.match(re);
    if (m) {
      const rc = cleanRef(m[1]);
      if (rc) return rc;
    }
  }
  return null;
}

function domainOfUrl(rawUrl) {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

// ─── Trích mọi URL trong topAds ────────────────────────────────────────────
// topAds là String? chứa JSON (sync-upsert.ts:545 jsonStr(item.topAds, 20)).
// Shape mỗi ad theo parsers/ad.js: { ..., finalUrls: [...] }. Có fallback
// finalUrl/final_url ở một số bản parser cũ nên gom cả hai.
function urlsFromTopAds(topAdsRaw) {
  if (typeof topAdsRaw !== 'string' || !topAdsRaw) return { urls: [], adCount: 0, parseError: null };
  let parsed;
  try {
    parsed = JSON.parse(topAdsRaw);
  } catch (e) {
    return { urls: [], adCount: 0, parseError: e.message };
  }
  const ads = Array.isArray(parsed) ? parsed : [];
  const urls = [];
  for (const ad of ads) {
    if (!ad || typeof ad !== 'object') continue;
    const fu = ad.finalUrls ?? ad.final_urls;
    if (Array.isArray(fu)) {
      for (const u of fu) if (typeof u === 'string' && u) urls.push(u);
    }
    const single = ad.finalUrl ?? ad.final_url;
    if (typeof single === 'string' && single) urls.push(single);
  }
  return { urls, adCount: ads.length, parseError: null };
}

function pad(s, n) {
  const t = String(s ?? '');
  return t.length >= n ? t.slice(0, n) : t + ' '.repeat(n - t.length);
}

async function main() {
  console.log('\nproject-cockpit · A2-0 · TRINH SÁT refCode từ topAds  [CHỈ ĐỌC]');
  console.log(`REF_PARAM_KEYS lấy từ: ${REF_KEYS_SOURCE}`);
  console.log(`  ${REF_PARAM_KEYS.length} khoá — ${REF_PARAM_KEYS.join(', ')}\n`);

  const accounts = await prisma.googleAdsAccount.findMany({
    select: { id: true, cid: true, workspaceId: true, topAds: true },
    orderBy: { id: 'asc' },
  });

  const rows = [];
  let noTopAds = 0;
  let topAdsParseError = 0;
  let hasAdsNoRef = 0;
  const pairSet = new Map(); // "domain|refCode" -> count CID

  for (const a of accounts) {
    const { urls, adCount, parseError } = urlsFromTopAds(a.topAds);
    if (parseError) { topAdsParseError++; continue; }
    if (adCount === 0) { noTopAds++; continue; }

    const refs = new Map(); // refCode -> Set(domain)
    for (const u of urls) {
      const rc = parseRefCodeFromUrl(u);
      if (!rc) continue;
      const dom = domainOfUrl(u) || '(?)';
      if (!refs.has(rc)) refs.set(rc, new Set());
      refs.get(rc).add(dom);
    }

    if (refs.size === 0) { hasAdsNoRef++; continue; }

    const domains = new Set();
    for (const set of refs.values()) for (const d of set) domains.add(d);
    for (const [rc, ds] of refs.entries()) {
      for (const d of ds) {
        const key = `${d}|${rc}`;
        pairSet.set(key, (pairSet.get(key) || 0) + 1);
      }
    }

    rows.push({
      cid: a.cid,
      workspaceId: a.workspaceId,
      domains: [...domains],
      refCodes: [...refs.keys()],
      adCount,
      urlCount: urls.length,
    });
  }

  const ok1 = rows.filter((r) => r.refCodes.length === 1);
  const violations = rows.filter((r) => r.refCodes.length > 1);

  // ─── Bảng CID có ref ─────────────────────────────────────────────────────
  console.log('─── CID CÓ refCode ────────────────────────────────────────────────');
  console.log(`${pad('CID', 16)}${pad('ws', 4)}${pad('domain', 26)}${pad('refCode(s)', 34)}${pad('ad', 4)}url`);
  const toShow = SHOW_ALL ? rows : rows.slice(0, 60);
  for (const r of toShow) {
    const flag = r.refCodes.length > 1 ? '🟥 ' : '';
    console.log(
      pad(r.cid, 16) + pad(r.workspaceId, 4) + pad(r.domains.join(','), 26) +
      pad(flag + r.refCodes.join(' | '), 34) + pad(r.adCount, 4) + r.urlCount,
    );
  }
  if (!SHOW_ALL && rows.length > 60) console.log(`  … còn ${rows.length - 60} dòng — thêm --all để xem hết`);

  // ─── Vi phạm INV-1 ───────────────────────────────────────────────────────
  console.log('\n─── 🟥 INV-1 · CID có ≥2 refCode ──────────────────────────────────');
  if (violations.length === 0) {
    console.log('  (không thấy trong mẫu — xem GIỚI HẠN ở cuối trước khi kết luận)');
  } else {
    for (const v of violations) {
      console.log(`  ${v.cid}  ws=${v.workspaceId}  refs=[${v.refCodes.join(' | ')}]  domains=[${v.domains.join(',')}]  ad=${v.adCount}`);
    }
  }

  // ─── Cặp (domain, refCode) distinct ──────────────────────────────────────
  console.log('\n─── CẶP (domain, refCode) DISTINCT — đối chiếu cột U của sheet ────');
  const pairs = [...pairSet.entries()].sort((a, b) => b[1] - a[1]);
  for (const [key, n] of pairs) {
    const [d, rc] = key.split('|');
    console.log(`  ${pad(d, 30)}${pad(rc, 34)}${n} CID`);
  }
  console.log(`  → tổng ${pairs.length} cặp distinct`);

  // ─── Tổng kết ────────────────────────────────────────────────────────────
  console.log('\n─── TỔNG KẾT ──────────────────────────────────────────────────────');
  console.log(`  tổng CID                        : ${accounts.length}`);
  console.log(`  CID không có topAds             : ${noTopAds}`);
  console.log(`  CID topAds hỏng JSON            : ${topAdsParseError}`);
  console.log(`  CID có ad nhưng 0 refCode       : ${hasAdsNoRef}`);
  console.log(`  CID có ĐÚNG 1 refCode  ✅       : ${ok1.length}   ← gán affiliateOfferId được`);
  console.log(`  CID có ≥2 refCode      🟥       : ${violations.length}   ← INV-1 vi phạm`);
  console.log(`  cặp (domain, refCode) distinct  : ${pairs.length}`);

  console.log('\n─── 🟥 GIỚI HẠN CỦA PHÉP ĐO NÀY ───────────────────────────────────');
  console.log('  topAds bị cắt ở 20 ad/CID (sync-upsert.ts:545 jsonStr(item.topAds, 20)).');
  console.log('  ⇒ INV-1 kiểm trên mẫu ≤20 ad, KHÔNG phải toàn bộ ad của CID.');
  console.log('  ⇒ "0 vi phạm" = KHÔNG THẤY vi phạm trong mẫu, KHÔNG phải "chắc chắn không có".');
  console.log('  Script này KHÔNG ghi gì vào DB.\n');
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (err) => {
    console.error('RECON FAILED:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
