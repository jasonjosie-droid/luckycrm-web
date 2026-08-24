// project-cockpit · Phase A2 (2026-08-10 · v3) + §HF-LINK (2026-08-24 · v4).
//
// 🟥 v1 (2026-08-09) đọc `Campaign.derivedRefCode` — SAI CỘT NGUỒN.
// 🟥 v2 mirror inline REF_PARAM_KEYS + parser + normDomain + extractPairs.
// 🟥 v3 (2026-08-10) rút MỘT NGUỒN chung `scripts/lib/topads-ref.mjs`.
// 🟥 v4 (2026-08-24) — §HF-LINK · D239:
//   Rút cặp từ HỢP hai nguồn URL LPP gửi: `finalUrls` (cấp tài khoản) và
//   URL trong `topAds` (danh sách quảng cáo). Đo prod 24/08 · 155 CID: chỉ
//   dùng `topAds` bỏ lỡ 63 CID chưa nối dự án mà đã có `finalUrls`.
//   Sync-upsert cắt CẢ HAI (topAds:20 · finalUrls:50 · sync-upsert.ts:556,560)
//   nên không nguồn nào bao trọn nguồn kia về nội dung ⇒ hợp là bắt buộc.
//
// 🟥 KHÔNG GỠ LIÊN KẾT ĐANG CÓ (§HF-LINK điều dặn 2):
//   Script chỉ GÁN cho CID chưa có `affiliateOfferId`. CID đã có liên kết
//   mà tập URL rộng hơn cho cặp khác đi vào HAI NHÓM BÁO CÁO MỚI — không
//   đụng dữ liệu. Gỡ liên kết là rút CID khỏi mọi con số của dự án; việc đó
//   do Jason quyết sau khi nhìn danh sách.
//
// 🟥 INV-1 GIỮ NGUYÊN (D233):
//   CID cho >1 pair ⇒ INV1_VIOLATION, để trống. Cấm chia tỷ lệ.
//
// Logic v4:
//   1) Với mỗi CID có `topAds` HOẶC `finalUrls` NOT NULL:
//        - extractPairsFromAccount({topAds, finalUrls}) → distinct pairs
//   2) Bốn nhánh gán cho CID CHƯA có `affiliateOfferId` (giữ nguyên):
//        Case A · 0 pair → skip, không report
//        Case B-a · 1 pair + thiếu cha → MISSING_PARENT_PROJECT
//        Case B-b/c · 1 pair + đủ → gán (tạo con nếu thiếu)
//        Case C · >1 pair → INV1_VIOLATION, không gán (D233)
//   3) HAI NHÓM BÁO CÁO MỚI cho CID đã có `affiliateOfferId`:
//        CONTRADICTS_EXISTING_LINK · CID đã có liên kết, tập URL rộng hơn
//          cho ≥2 pair — dữ liệu mới mâu thuẫn với liên kết cũ.
//        DIFFERS_FROM_EXISTING_LINK · CID đã có liên kết, tập rộng cho
//          đúng 1 pair NHƯNG cặp đó trỏ offer khác liên kết hiện tại.
//      🟥 KHÔNG đụng dữ liệu — chỉ ghi ra để Jason xem.
//
// Usage:
//   docker exec luckycrm_web node scripts/backfill-affiliate-offer-id.mjs --dry-run
//   docker exec luckycrm_web node scripts/backfill-affiliate-offer-id.mjs
//
// Report: scripts/reports/inv1-violations-<timestamp>.csv
//   kind, cid, workspaceId, domain, refCode, so_pair, pairs, reason

import { PrismaClient } from '@prisma/client';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPairsFromAccount, sourceOfPair } from './lib/topads-ref.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const SELF_TEST = args.includes('--self-test');

const REPORT_DIR = resolve(__dirname, 'reports');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const REPORT_PATH = resolve(REPORT_DIR, `inv1-violations-${stamp}.csv`);

// ─── PURE · evaluateInv1Status ────────────────────────────────────────────
// Trả về { kind, lines } — không side effect, không đụng DB, chạy được ở
// --self-test. Luật (A2-3 việc 2, 10/08):
//   violationsCount>0  || missingParentCount>0 → 'ISSUES' (kèm bullet 2 loại)
//   sampleSize === 0                            → 'WARN'   (mẫu rỗng, KHÔNG ✅)
//   sampleSize > 0 && cả 2 = 0                  → 'OK'     (`✅ 0/N vi phạm`)
// `sampleSize` = số CID có ≥1 pair (được đánh giá cho INV-1), KHÔNG phải
// số CID lấy về từ DB.
function evaluateInv1Status({ sampleSize, violationsCount, missingParentCount }) {
  if (violationsCount > 0 || missingParentCount > 0) {
    const lines = [];
    if (missingParentCount > 0) {
      lines.push(`   → ${missingParentCount} MISSING_PARENT_PROJECT · Jason vào UI /affiliate thêm dự án cha, chạy lại backfill.`);
    }
    if (violationsCount > 0) {
      lines.push(`   → ${violationsCount} CID INV1_VIOLATION cần xử tay (KHÔNG tự pro-rata).`);
    }
    return { kind: 'ISSUES', lines };
  }
  if (sampleSize === 0) {
    return {
      kind: 'WARN',
      lines: [
        '⚠ KHÔNG ĐỦ DỮ LIỆU ĐỂ KIỂM (0 CID có refCode được đánh giá cho INV-1)',
        '  · Kịch bản: topAds+finalUrls trống ở mọi CID, HOẶC URL có nhưng thiếu tham số ref quen thuộc.',
        '  · Đây KHÔNG phải "đèn xanh" — chưa có đầu vào để kiểm. Xem A2-0 (recon) để chẩn đoán.',
      ],
    };
  }
  return {
    kind: 'OK',
    lines: [`✅ 0/${sampleSize} vi phạm INV-1 · 0 MISSING_PARENT (cỡ mẫu = CID có ≥1 pair).`],
  };
}

// ─── --self-test · đột biến chứng minh phép đo BIẾT KÊU ──────────────────
// Không đụng DB. Chạy: `node scripts/backfill-affiliate-offer-id.mjs --self-test`
if (SELF_TEST) {
  console.log('─── SELF-TEST evaluateInv1Status — không đụng DB ────────────');
  const scenarios = [
    { name: 'CHIỀU A · mẫu = 0 (đột biến ép mẫu về 0)                       ',
      input: { sampleSize: 0, violationsCount: 0, missingParentCount: 0 },
      expectKind: 'WARN' },
    { name: 'CHIỀU B · mẫu = 85, 0 vi phạm, 0 missing (kỳ vọng ✅ cỡ mẫu)   ',
      input: { sampleSize: 85, violationsCount: 0, missingParentCount: 0 },
      expectKind: 'OK' },
    { name: 'CHIỀU C · mẫu = 85, 3 vi phạm INV-1, 0 missing (kỳ vọng ISSUES)',
      input: { sampleSize: 85, violationsCount: 3, missingParentCount: 0 },
      expectKind: 'ISSUES' },
  ];
  let fail = 0;
  for (const sc of scenarios) {
    const r = evaluateInv1Status(sc.input);
    const ok = r.kind === sc.expectKind;
    console.log('');
    console.log(`${ok ? '✓' : '✗'} ${sc.name}`);
    console.log(`  input  = ${JSON.stringify(sc.input)}`);
    console.log(`  kind   = ${r.kind}   (kỳ vọng ${sc.expectKind})`);
    for (const ln of r.lines) console.log(`  ${ln}`);
    if (!ok) fail++;
  }
  console.log('');
  // 🟥 Guard chốt: chiều A CẤM ra 'OK' (đó là bug A2-3 việc 2 gốc).
  const a = evaluateInv1Status({ sampleSize: 0, violationsCount: 0, missingParentCount: 0 });
  if (a.kind === 'OK') {
    console.error('🟥 SELF-TEST FAIL — chiều A ra OK (dương giả, bug A2-3 việc 2 quay lại)');
    process.exit(2);
  }
  if (fail > 0) {
    console.error(`🟥 SELF-TEST FAIL — ${fail}/${scenarios.length} chiều sai kỳ vọng`);
    process.exit(2);
  }
  console.log('✅ SELF-TEST PASS — mẫu=0 ra WARN (không OK), mẫu>0 sạch ra OK có cỡ mẫu.');
  process.exit(0);
}

const prisma = new PrismaClient();

async function main() {
  console.log(`project-cockpit A2 · backfill affiliateOfferId v4 ${DRY_RUN ? '[DRY RUN]' : '[LIVE]'}\n`);
  console.log(`§HF-LINK (D239) — rút cặp từ HỢP topAds + finalUrls`);
  console.log(`(sync-upsert cắt topAds:20 ad · finalUrls:50 URL — sync-upsert.ts:556,560)\n`);

  // ─── TRƯỚC ─────────────────────────────────────────────────────────
  const totalCids = await prisma.googleAdsAccount.count();
  const beforeSet = await prisma.googleAdsAccount.count({ where: { affiliateOfferId: { not: null } } });
  const beforeNull = totalCids - beforeSet;
  const totalOffers = await prisma.affiliateOffer.count();
  const totalParents = await prisma.affiliateOffer.count({ where: { parentOfferId: null } });
  const totalChildren = totalOffers - totalParents;
  console.log('─── TRƯỚC ─────────────────────────────────');
  console.log(`  tổng CID                  : ${totalCids}`);
  console.log(`  affiliateOfferId đã set   : ${beforeSet}`);
  console.log(`  affiliateOfferId = NULL   : ${beforeNull}`);
  console.log(`  AffiliateOffer tổng       : ${totalOffers} (cha ${totalParents} + con ${totalChildren})`);
  console.log('');

  // ─── Đọc CID có topAds HOẶC finalUrls (D239 · mở cửa đọc) ──────────
  const accounts = await prisma.googleAdsAccount.findMany({
    where: {
      OR: [
        { topAds: { not: null } },
        { finalUrls: { not: null } },
      ],
    },
    select: {
      id: true, cid: true, workspaceId: true,
      topAds: true, finalUrls: true,
      affiliateOfferId: true,
    },
  });
  let havingTopAds = 0, havingFinalUrls = 0, havingBoth = 0;
  for (const a of accounts) {
    const t = a.topAds != null;
    const f = a.finalUrls != null;
    if (t) havingTopAds++;
    if (f) havingFinalUrls++;
    if (t && f) havingBoth++;
  }
  console.log(`Đọc ${accounts.length} CID (topAds HOẶC finalUrls NOT NULL).`);
  console.log(`  · có topAds       : ${havingTopAds}`);
  console.log(`  · có finalUrls    : ${havingFinalUrls}`);
  console.log(`  · có cả hai       : ${havingBoth}`);
  console.log(`  (${totalCids - accounts.length} CID không có nguồn nào — giữ affiliateOfferId=NULL, không report.)\n`);

  const violations = [];     // Case C · CID CHƯA có link · >1 pair
  const missingParent = [];  // Case B-a · CID CHƯA có link · 1 pair · thiếu cha
  const willResolve = [];    // Case B-b/c · CID CHƯA có link · 1 pair · đủ → gán
  const contradicts = [];    // HF-LINK · CID ĐÃ có link · ≥2 pair mới
  const differs = [];        // HF-LINK · CID ĐÃ có link · 1 pair mới TRỎ OFFER KHÁC
  let noPair = 0;
  let parseErrorTopAds = 0;
  let parseErrorFinalUrls = 0;

  for (const acc of accounts) {
    const result = extractPairsFromAccount({ topAds: acc.topAds, finalUrls: acc.finalUrls });
    if (result.sources.topAds.parseError) parseErrorTopAds++;
    if (result.sources.finalUrls.parseError) parseErrorFinalUrls++;

    const pairs = result.pairs;
    if (pairs.length === 0) { noPair++; continue; }

    const alreadyLinked = acc.affiliateOfferId != null;

    if (alreadyLinked) {
      // §HF-LINK · KHÔNG đụng liên kết đang có — chỉ báo cáo.
      if (pairs.length >= 2) {
        contradicts.push({
          cid: acc.cid,
          workspaceId: acc.workspaceId,
          existingOfferId: acc.affiliateOfferId,
          so_pair: pairs.length,
          pairs: pairs.map((p) => `${p.domain}|${p.refCode}`).join(' ; '),
        });
      } else {
        // Đúng 1 pair mới — so với offer đang có xem có cùng cặp không.
        const existing = await prisma.affiliateOffer.findUnique({
          where: { id: acc.affiliateOfferId },
          select: { id: true, workspaceId: true, landingDomain: true, refCode: true },
        });
        if (existing) {
          const sameDomain = (existing.landingDomain || '').toLowerCase() === pairs[0].domain.toLowerCase();
          const sameRef = (existing.refCode || '') === pairs[0].refCode;
          if (!(sameDomain && sameRef)) {
            differs.push({
              cid: acc.cid,
              workspaceId: acc.workspaceId,
              existingOfferId: existing.id,
              existingDomain: existing.landingDomain,
              existingRefCode: existing.refCode,
              newDomain: pairs[0].domain,
              newRefCode: pairs[0].refCode,
            });
          }
        }
      }
      continue;
    }

    // CID CHƯA có link — bốn nhánh cũ giữ nguyên.
    if (pairs.length > 1) {
      violations.push({
        cid: acc.cid,
        workspaceId: acc.workspaceId,
        so_pair: pairs.length,
        pairs: pairs.map((p) => `${p.domain}|${p.refCode}`).join(' ; '),
      });
      continue;
    }
    willResolve.push({
      accountId: acc.id,
      cid: acc.cid,
      workspaceId: acc.workspaceId,
      topAds: acc.topAds,
      finalUrls: acc.finalUrls,
      domain: pairs[0].domain,
      refCode: pairs[0].refCode,
    });
  }

  console.log(`Aggregate xong:`);
  console.log(`  CID chưa link · 1 pair (chờ resolve)              : ${willResolve.length}`);
  console.log(`  CID chưa link · >1 pair (INV-1 vi phạm)           : ${violations.length}`);
  console.log(`  CID chưa link · 0 pair (không refCode)            : ${noPair}`);
  console.log(`  CID ĐÃ link  · ≥2 pair mới (CONTRADICTS)          : ${contradicts.length}`);
  console.log(`  CID ĐÃ link  · 1 pair mới trỏ offer khác (DIFFERS): ${differs.length}`);
  if (parseErrorTopAds > 0 || parseErrorFinalUrls > 0) {
    console.log(`  parse-error topAds   : ${parseErrorTopAds}`);
    console.log(`  parse-error finalUrls: ${parseErrorFinalUrls}`);
    console.log(`  (một nguồn hỏng KHÔNG giết nguồn kia — pair vẫn ra từ nguồn còn nguyên.)`);
  }
  console.log('');

  // ─── Resolve từng CID theo triple (ws, domain, refCode) ───────────
  let updated = 0;
  let childCreated = 0;
  const assignedRows = []; // {cid, ws, domain, refCode, source, childId}
  for (const row of willResolve) {
    // Cha: (ws, LOWER(domain)) WHERE parentOfferId IS NULL (partial unique · 10/08).
    // Dùng insensitive match để phòng cha có case khác (dù import đã lowercase).
    const parent = await prisma.affiliateOffer.findFirst({
      where: {
        workspaceId: row.workspaceId,
        landingDomain: { equals: row.domain, mode: 'insensitive' },
        parentOfferId: null,
      },
      select: { id: true, offerName: true, landingDomain: true, payoutModel: true, defaultCurrency: true },
    });
    if (!parent) {
      missingParent.push({
        cid: row.cid,
        workspaceId: row.workspaceId,
        domain: row.domain,
        refCode: row.refCode,
      });
      continue;
    }

    // Con: (ws, LOWER(domain), refCode) WHERE parentOfferId IS NOT NULL.
    let child = await prisma.affiliateOffer.findFirst({
      where: {
        workspaceId: row.workspaceId,
        landingDomain: { equals: row.domain, mode: 'insensitive' },
        refCode: row.refCode,
        parentOfferId: { not: null },
      },
      select: { id: true },
    });

    if (!child) {
      // Tự sinh con — Jason chốt A2 câu 1 (2026-08-10). Con giữ cùng
      // landingDomain + payoutModel + defaultCurrency với cha; refCode
      // và parentOfferId là mới. Các cột nghiên cứu (searchedAt/niche/…)
      // NULL — nếu app cần thì đi qua cha (parentOfferId join).
      if (!DRY_RUN) {
        child = await prisma.affiliateOffer.create({
          data: {
            workspaceId: row.workspaceId,
            offerName: `${parent.offerName} · ref: ${row.refCode}`,
            landingDomain: parent.landingDomain,
            refCode: row.refCode,
            parentOfferId: parent.id,
            payoutModel: parent.payoutModel,
            defaultCurrency: parent.defaultCurrency,
          },
          select: { id: true },
        });
        childCreated++;
      } else {
        child = { id: 0 }; // dry-run placeholder — không update thật
        childCreated++;
      }
    }

    const source = sourceOfPair(
      { topAds: row.topAds, finalUrls: row.finalUrls },
      { domain: row.domain, refCode: row.refCode },
    );

    if (!DRY_RUN && child.id > 0) {
      await prisma.googleAdsAccount.update({
        where: { id: row.accountId },
        data: { affiliateOfferId: child.id },
      });
      updated++;
      assignedRows.push({ cid: row.cid, ws: row.workspaceId, domain: row.domain, refCode: row.refCode, source, childId: child.id });
    } else if (DRY_RUN) {
      updated++;
      assignedRows.push({ cid: row.cid, ws: row.workspaceId, domain: row.domain, refCode: row.refCode, source, childId: 0 });
    }
  }

  // Đếm nguồn của các dòng gán mới.
  const bySource = { topAds: 0, finalUrls: 0, both: 0 };
  for (const r of assignedRows) bySource[r.source]++;

  // ─── SAU ───────────────────────────────────────────────────────────
  const afterSet = await prisma.googleAdsAccount.count({ where: { affiliateOfferId: { not: null } } });
  const afterNull = totalCids - afterSet;
  const afterChildren = await prisma.affiliateOffer.count({ where: { parentOfferId: { not: null } } });
  console.log('─── SAU ───────────────────────────────────');
  console.log(`  affiliateOfferId đã set   : ${afterSet}  (Δ ${afterSet - beforeSet})`);
  console.log(`  affiliateOfferId = NULL   : ${afterNull}  (Δ ${afterNull - beforeNull})`);
  console.log(`  AffiliateOffer con        : ${afterChildren}  (Δ ${afterChildren - totalChildren})`);
  console.log('─── SUMMARY ───────────────────────────────');
  console.log(`  resolved (updated CID)              : ${updated}  ${DRY_RUN ? '(dry-run, không ghi)' : ''}`);
  console.log(`  child rows created                  : ${childCreated}  ${DRY_RUN ? '(dry-run)' : ''}`);
  console.log(`  missing parent (Jason cần thêm cha) : ${missingParent.length}`);
  console.log(`  INV-1 violation (D233, bỏ qua)      : ${violations.length}`);
  console.log(`  CONTRADICTS_EXISTING_LINK (báo)     : ${contradicts.length}`);
  console.log(`  DIFFERS_FROM_EXISTING_LINK (báo)    : ${differs.length}`);
  console.log(`  0 pair (skip, không report)         : ${noPair}`);
  console.log(`  nguồn cặp của dòng gán mới          : topAds=${bySource.topAds}  finalUrls=${bySource.finalUrls}  both=${bySource.both}`);
  console.log('');

  // ─── Xuất báo cáo + thông điệp trạng thái ─────────────────────────
  // Cỡ mẫu = CID được đánh giá cho INV-1 = CID có ≥1 pair. accounts.length
  // (số CID lấy về) là ĐẠI LƯỢNG SAI cho câu "có đầu vào để kiểm không".
  const sampleSize = willResolve.length + violations.length;

  const hasAnyReport = violations.length > 0 || missingParent.length > 0
                    || contradicts.length > 0 || differs.length > 0;

  if (hasAnyReport) {
    if (!existsSync(REPORT_DIR)) mkdirSync(REPORT_DIR, { recursive: true });
    const lines = [];
    lines.push('kind,cid,workspaceId,domain,refCode,so_pair,pairs,reason');
    for (const v of violations) {
      lines.push(`INV1_VIOLATION,${csv(v.cid)},${v.workspaceId},,,${v.so_pair},${csv(v.pairs)},D233 · 1 CID nhiều (domain|refCode)`);
    }
    for (const m of missingParent) {
      lines.push(`MISSING_PARENT_PROJECT,${csv(m.cid)},${m.workspaceId},${csv(m.domain)},${csv(m.refCode)},1,,cha chưa có · UI /affiliate thêm dự án`);
    }
    for (const c of contradicts) {
      lines.push(`CONTRADICTS_EXISTING_LINK,${csv(c.cid)},${c.workspaceId},,,${c.so_pair},${csv(c.pairs)},offer#${c.existingOfferId} · KHÔNG đụng dữ liệu (§HF-LINK)`);
    }
    for (const d of differs) {
      lines.push(`DIFFERS_FROM_EXISTING_LINK,${csv(d.cid)},${d.workspaceId},${csv(d.newDomain)},${csv(d.newRefCode)},1,,offer#${d.existingOfferId} có ${csv(d.existingDomain || '')}|${csv(d.existingRefCode || '')} · KHÔNG đụng dữ liệu (§HF-LINK)`);
    }
    writeFileSync(REPORT_PATH, lines.join('\n') + '\n', 'utf8');
    console.log(`📄 báo cáo → ${REPORT_PATH}`);
    const status = evaluateInv1Status({
      sampleSize,
      violationsCount: violations.length,
      missingParentCount: missingParent.length,
    });
    for (const ln of status.lines) console.log(ln);
  } else {
    const status = evaluateInv1Status({
      sampleSize,
      violationsCount: 0,
      missingParentCount: 0,
    });
    for (const ln of status.lines) console.log(ln);
  }

  // Exit code khác 0 khi có INV1 violation — chặn CI.
  // MISSING_PARENT/CONTRADICTS/DIFFERS KHÔNG chặn (đó là trạng thái chờ Jason).
  if (violations.length > 0) {
    console.log('');
    console.log('🟥 CÓ INV-1 VIOLATION — chờ Jason quyết. CẤM pro-rata (D233).');
    process.exitCode = 2;
  }
}

function csv(s) {
  if (s == null) return '';
  const v = String(s);
  if (/[",\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (err) => {
    console.error('BACKFILL FAILED:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
