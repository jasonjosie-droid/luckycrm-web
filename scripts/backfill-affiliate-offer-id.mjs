// project-cockpit Phase A2 (2026-08-10 · v3) — nguồn TOPADS, import từ lib.
//
// 🟥 v1 (2026-08-09) đọc `Campaign.derivedRefCode` — SAI CỘT NGUỒN.
//    `Campaign.finalUrls` rỗng theo thiết kế CampaignService.List; URL thật
//    ở `GoogleAdsAccount.topAds`. PLAN §Phase C 10/08 chốt điều này.
// 🟥 v1 cũng resolve `(workspaceId, refCode)` — SAI KHOÁ. Số đo A2-0
//    chứng minh `floridaagent` xuất hiện ở everbee.io + vozo.ai,
//    `DONMCCLISH` ở keychron.com + colisnpai.com ⇒ 21 CID sẽ rơi vào
//    `multiple_domains_same_ref`. Khoá đúng = triple `(workspaceId,
//    landingDomain, refCode)` — Jason chốt 10/08.
// 🟥 v2 mirror inline REF_PARAM_KEYS + parser + normDomain + extractPairs.
//    Bản v3 (10/08) tách về `scripts/lib/topads-ref.mjs` — 1 nguồn, 3 script
//    import, chấm dứt drift âm thầm (bug C2 Jason review 10/08: recon nới
//    `final_urls`/`finalUrl`/`final_url` mà backfill KHÔNG nới).
//
// 🟥 A2-3 việc 2 (10/08) — DỌN THÔNG ĐIỆP DỐI:
//    Bản trước in `✅ Không có MISSING_PARENT / INV-1 violation.` dưới điều
//    kiện `else if (accounts.length > 0)`. `accounts.length` = số CID lấy về
//    (155) — KHÔNG phải số CID được đánh giá cho INV-1. Kịch bản 0-CID-có-ref
//    (mọi CID đều pairs.length===0) VẪN thoả 155 > 0 ⇒ VẪN in ✅ trên tập
//    RỖNG. Đó là giấy chứng nhận giả — chính xác cái đã lừa 1 vòng cook.
//    v3.1 canh bằng ĐẠI LƯỢNG ĐÚNG: cỡ mẫu = `willResolve.length +
//    violations.length` = CID có ≥1 pair. Mẫu=0 → ⚠, không ✅.
//    Đột biến chứng minh: chạy `node scripts/backfill-affiliate-offer-id.mjs
//    --self-test` — dán output cả 2 chiều (mẫu=0 → ⚠ · mẫu=85 sạch → ✅ 0/85).
//
// Logic v3:
//   1) Với mỗi CID có topAds NOT NULL:
//        - extractPairsFromTopAds(topAds) → distinct [{domain, refCode}]
//   2) Case A · CID 0 pair → skip, KHÔNG report
//   3) Case B · CID có ĐÚNG 1 pair (domain, refCode):
//        a) Cha `(ws, domain) parentOfferId IS NULL` KHÔNG có →
//             skip + report `MISSING_PARENT_PROJECT` (Jason vào UI /affiliate
//             thêm dự án cha, chạy lại backfill sẽ auto resolve)
//        b) Cha có, con `(ws, domain, refCode) parentOfferId IS NOT NULL`
//           KHÔNG có → CREATE con (tự sinh, Jason chốt A2 câu 1) +
//           UPDATE CID.affiliateOfferId = con.id
//        c) Cha + con có → UPDATE CID.affiliateOfferId = con.id
//   4) Case C · CID có >1 pair (INV-1 vi phạm, D3):
//        → skip + report `INV1_VIOLATION`, CID.affiliateOfferId = NULL
//        (KHÔNG tự pro-rata; DATA_CONTRACT §1 + PLAN R1)
//
// Tiên quyết:
//   - Migration 20260809000000_cockpit_a_project_schema đã apply.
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
import { extractPairsFromTopAds } from './lib/topads-ref.mjs';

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
        '  · Kịch bản: topAds trống ở mọi CID, HOẶC topAds có URL nhưng thiếu tham số ref quen thuộc.',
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
  console.log(`project-cockpit A2 · backfill affiliateOfferId v3 ${DRY_RUN ? '[DRY RUN]' : '[LIVE]'}\n`);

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

  // ─── Đọc topAds cho MỌI CID ────────────────────────────────────────
  const accounts = await prisma.googleAdsAccount.findMany({
    where: { topAds: { not: null } },
    select: { id: true, cid: true, workspaceId: true, topAds: true },
  });
  console.log(`Đọc ${accounts.length} CID có topAds NOT NULL. (${totalCids - accounts.length} CID không có topAds — sẽ giữ affiliateOfferId=NULL, không report.)\n`);

  const violations = []; // Case C · D3
  const missingParent = []; // Case B-a
  const willResolve = []; // Case B-b/c → sẽ ghi
  let noPair = 0;

  for (const acc of accounts) {
    const { pairs } = extractPairsFromTopAds(acc.topAds);
    if (pairs.length === 0) { noPair++; continue; }
    if (pairs.length > 1) {
      violations.push({
        cid: acc.cid,
        workspaceId: acc.workspaceId,
        so_pair: pairs.length,
        pairs: pairs.map((p) => `${p.domain}|${p.refCode}`).join(' ; '),
      });
      continue;
    }
    willResolve.push({ accountId: acc.id, cid: acc.cid, workspaceId: acc.workspaceId, domain: pairs[0].domain, refCode: pairs[0].refCode });
  }

  console.log(`Aggregate xong:`);
  console.log(`  đúng 1 pair (chờ resolve): ${willResolve.length}`);
  console.log(`  >1 pair (INV-1 vi phạm)  : ${violations.length}`);
  console.log(`  0 pair (topAds không ref): ${noPair}`);
  console.log('');

  // ─── Resolve từng CID theo triple (ws, domain, refCode) ───────────
  let updated = 0;
  let childCreated = 0;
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

    if (!DRY_RUN && child.id > 0) {
      await prisma.googleAdsAccount.update({
        where: { id: row.accountId },
        data: { affiliateOfferId: child.id },
      });
      updated++;
    } else if (DRY_RUN) {
      updated++; // đếm dry-run
    }
  }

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
  console.log(`  INV-1 violation (D3, bỏ qua)        : ${violations.length}`);
  console.log(`  0 pair (skip, không report)         : ${noPair}`);
  console.log('');

  // ─── Xuất báo cáo + thông điệp trạng thái ─────────────────────────
  // Cỡ mẫu = CID được đánh giá cho INV-1 = CID có ≥1 pair. accounts.length
  // (số CID lấy về) là ĐẠI LƯỢNG SAI cho câu "có đầu vào để kiểm không".
  const sampleSize = willResolve.length + violations.length;

  if (violations.length > 0 || missingParent.length > 0) {
    if (!existsSync(REPORT_DIR)) mkdirSync(REPORT_DIR, { recursive: true });
    const lines = [];
    lines.push('kind,cid,workspaceId,domain,refCode,so_pair,pairs,reason');
    for (const v of violations) {
      lines.push(`INV1_VIOLATION,${csv(v.cid)},${v.workspaceId},,,${v.so_pair},${csv(v.pairs)},D3 · 1 CID nhiều (domain|refCode)`);
    }
    for (const m of missingParent) {
      lines.push(`MISSING_PARENT_PROJECT,${csv(m.cid)},${m.workspaceId},${csv(m.domain)},${csv(m.refCode)},1,,cha chưa có · UI /affiliate thêm dự án`);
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
  // MISSING_PARENT KHÔNG chặn (đó là trạng thái đang chờ Jason).
  if (violations.length > 0) {
    console.log('');
    console.log('🟥 CÓ INV-1 VIOLATION — chờ Jason quyết. CẤM pro-rata.');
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
