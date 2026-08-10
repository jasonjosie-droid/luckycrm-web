// project-cockpit Phase A2 (2026-08-10 · v3) — REPORT-ONLY, không ghi.
//
// 🟥 Bản v2 đề xuất `updateMany(Campaign SET derivedRefCode = <ref>)` cho mọi
//    campaign của CID. Jason review 10/08 CHẶN — 2 lý do:
//
//    1. GUARD INV-1 CỦA DATA_CONTRACT §1 THÀNH VÔ HIỆU.
//       Guard đó so `c.derivedRefCode <> o.refCode` (Campaign so với ref của
//       CID chứa nó). Nếu ta ghi derivedRefCode = ref cấp CID (từ topAds),
//       hai vế bằng nhau THEO KIẾN TRÚC (cùng nguồn) ⇒ guard KHÔNG BAO GIỜ
//       kêu, kể cả khi thực tế có "campaign lạc ref". Bàn thờ giả.
//
//    2. KHÔNG AI ĐỌC CỘT ĐÓ HIỆN TẠI:
//       grep -rn derivedRefCode src/ = 0 hit. `queryTopProjects` dùng
//       `DailyRollupByOffer.refCode` (đã pre-aggregate). Ghi để làm gì?
//
//    ⇒ Script này giữ chế độ BÁO CÁO: in bảng CID → ref (từ topAds), đối
//      chiếu với refCode ở AffiliateOffer (nếu có), KHÔNG update Campaign.
//      Nếu tương lai có nhu cầu ghi, phải thiết kế guard INV-1 CHÉO NGUỒN
//      (ví dụ so topAds vs finalUrls thực khi CampaignService.List sửa để
//      trả URL), Jason chốt riêng — script này KHÔNG tự quyết.
//
// 🟥 Tên vẫn là `backfill-refcode.mjs` — giữ để tương thích docs (memory
//    project_cockpit_a_shipped nhắc tên này). Nhưng HÀNH VI ĐÃ ĐỔI. Banner
//    khi chạy nói rõ REPORT-ONLY để người vận hành không nhầm.
//
// Usage (mọi mode đều CHỈ ĐỌC — --dry-run là redundant nhưng vẫn nhận):
//   docker exec luckycrm_web node scripts/backfill-refcode.mjs
//   docker exec luckycrm_web node scripts/backfill-refcode.mjs --dry-run

import { PrismaClient } from '@prisma/client';
import { extractPairsFromTopAds } from './lib/topads-ref.mjs';

const prisma = new PrismaClient();

function pad(s, n) {
  const t = String(s ?? '');
  return t.length >= n ? t.slice(0, n) : t + ' '.repeat(n - t.length);
}

async function main() {
  const startMs = Date.now();
  console.log(`project-cockpit A2 · backfill-refcode v3 [REPORT-ONLY · KHÔNG GHI]\n`);

  // ─── State hiện tại của Campaign.derivedRefCode ────────────────────
  const beforeTotal = await prisma.campaign.count();
  const beforeNull = await prisma.campaign.count({ where: { derivedRefCode: null } });
  console.log('─── Campaign.derivedRefCode (hiện trạng, chỉ đọc) ─');
  console.log(`  tổng Campaign         : ${beforeTotal}`);
  console.log(`  derivedRefCode = NULL : ${beforeNull}`);
  console.log('');

  // ─── Aggregate ref per CID từ topAds ───────────────────────────────
  const accounts = await prisma.googleAdsAccount.findMany({
    where: { topAds: { not: null } },
    select: { id: true, cid: true, workspaceId: true, topAds: true },
    orderBy: { id: 'asc' },
  });
  console.log(`Đọc ${accounts.length} CID có topAds NOT NULL.\n`);

  const singleRef = []; // { cid, ws, domain, refCode, accountId }
  const violations = [];
  let noPair = 0;

  for (const acc of accounts) {
    const { pairs } = extractPairsFromTopAds(acc.topAds);
    if (pairs.length === 0) { noPair++; continue; }
    if (pairs.length > 1) {
      violations.push({ cid: acc.cid, ws: acc.workspaceId, pairs });
      continue;
    }
    singleRef.push({
      cid: acc.cid,
      ws: acc.workspaceId,
      domain: pairs[0].domain,
      refCode: pairs[0].refCode,
      accountId: acc.id,
    });
  }

  // ─── Bảng CID → ref (đầu 60) ───────────────────────────────────────
  console.log('─── CID có ĐÚNG 1 ref (mẫu, sort theo cid) ───────────────');
  console.log(`${pad('CID', 16)}${pad('ws', 4)}${pad('domain', 26)}refCode`);
  for (const r of singleRef.slice(0, 60)) {
    console.log(pad(r.cid, 16) + pad(r.ws, 4) + pad(r.domain, 26) + r.refCode);
  }
  if (singleRef.length > 60) console.log(`  … còn ${singleRef.length - 60} dòng`);

  // ─── D3 vi phạm ────────────────────────────────────────────────────
  console.log('\n─── 🟥 D3 · CID có ≥2 (domain, refCode) ──────────────────');
  if (violations.length === 0) console.log('  (không thấy)');
  for (const v of violations) {
    console.log(`  ${v.cid}  ws=${v.ws}  pairs=[${v.pairs.map((p) => p.domain + '|' + p.refCode).join(' ; ')}]`);
  }

  // ─── Đối chiếu với AffiliateOffer con (nếu có) ────────────────────
  // Cho từng CID single-ref, kiểm xem con `(ws, domain, refCode)` đã có
  // chưa. Chỉ báo cáo, không ghi.
  let alreadyResolvable = 0;
  let missingChild = 0;
  let missingParent = 0;
  for (const r of singleRef) {
    const child = await prisma.affiliateOffer.findFirst({
      where: {
        workspaceId: r.ws,
        landingDomain: { equals: r.domain, mode: 'insensitive' },
        refCode: r.refCode,
        parentOfferId: { not: null },
      },
      select: { id: true },
    });
    if (child) { alreadyResolvable++; continue; }
    const parent = await prisma.affiliateOffer.findFirst({
      where: {
        workspaceId: r.ws,
        landingDomain: { equals: r.domain, mode: 'insensitive' },
        parentOfferId: null,
      },
      select: { id: true },
    });
    if (parent) missingChild++;
    else missingParent++;
  }

  // ─── Tổng kết ─────────────────────────────────────────────────────
  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\nDone in ${elapsed}s\n`);
  console.log('─── SUMMARY (CID breakdown) ───────────────');
  console.log(`  CID có ĐÚNG 1 pair                   : ${singleRef.length}`);
  console.log(`    ├─ đã có con AffiliateOffer        : ${alreadyResolvable}   ← backfill-affiliate-offer-id resolve được`);
  console.log(`    ├─ có cha, thiếu con               : ${missingChild}   ← backfill-affiliate-offer-id tự tạo con`);
  console.log(`    └─ thiếu cha (MISSING_PARENT)      : ${missingParent}   ← Jason vào UI /affiliate thêm`);
  console.log(`  CID D3 vi phạm (>1 pair)             : ${violations.length}`);
  console.log(`  CID 0 pair (topAds không ra ref)     : ${noPair}`);
  console.log('');
  console.log('─── ⚠ SCRIPT NÀY KHÔNG GHI ─────────────────');
  console.log('  Nếu muốn set affiliateOfferId cho CID → chạy backfill-affiliate-offer-id.mjs.');
  console.log('  Campaign.derivedRefCode CỐ Ý KHÔNG được ghi ở A2 — xem docstring đầu file.');
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (err) => {
    console.error('REPORT FAILED:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
