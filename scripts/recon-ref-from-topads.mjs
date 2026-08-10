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
//   ⇒ INV-1 = "1 CID phục vụ đúng 1 refCode"; topAds vốn theo TỪNG CID nên nối
//     thẳng CID → ref được, không cần đi vòng qua Campaign.derivedRefCode.
//
// MỤC ĐÍCH: trả lời 2 câu TRƯỚC khi viết bất kỳ script ghi nào —
//   1. INV-1 có đứng vững trên dữ liệu THẬT không? (lần backfill trước "0 vi phạm"
//      là trên tập RỖNG — 0 CID có refCode — nên không chứng minh được gì)
//   2. Có những cặp (domain, refCode) nào? → đối chiếu cột U "Link Ref" của sheet.
//
// 🟥 v3 (2026-08-10) — import từ scripts/lib/topads-ref.mjs. Không còn mirror
//    inline REF_PARAM_KEYS + parser. Lệch với lib là không tồn tại về mặt
//    logic — [[feedback_second_copy_always_drifts]].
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
import {
  REF_PARAM_KEYS,
  parseRefCode,
  normDomain,
  urlsFromTopAds,
} from './lib/topads-ref.mjs';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const SHOW_ALL = args.includes('--all');

function pad(s, n) {
  const t = String(s ?? '');
  return t.length >= n ? t.slice(0, n) : t + ' '.repeat(n - t.length);
}

async function main() {
  console.log('\nproject-cockpit · A2-0 · TRINH SÁT refCode từ topAds  [CHỈ ĐỌC]');
  console.log(`REF_PARAM_KEYS lấy từ: scripts/lib/topads-ref.mjs`);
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
      const rc = parseRefCode(u);
      if (!rc) continue;
      const dom = normDomain(u) || '(?)';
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
