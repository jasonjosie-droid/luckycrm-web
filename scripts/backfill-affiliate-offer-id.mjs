// project-cockpit Phase A (2026-08-09) · One-shot backfill
// GoogleAdsAccount.affiliateOfferId theo INV-1 (1 CID = 1 refCode).
//
// DATA_CONTRACT §7 bước 6:
//   Với mỗi CID, lấy refCode từ campaign của nó (Campaign.derivedRefCode).
//   - CID có >1 refCode DISTINCT → BỎ QUA + ghi vào file báo cáo
//     (vi phạm INV-1, người vận hành xử tay, KHÔNG tự pro-rata).
//   - CID không có ref → để null.
//   - CID có đúng 1 ref → resolve về AffiliateOffer con (parentOfferId IS NOT
//     NULL) khớp (workspaceId, refCode) — nếu không tìm thấy hàng con thì cũng
//     ghi vào báo cáo và bỏ qua (không tạo mới).
//
// Điều kiện tiên quyết:
//   - Migration 20260809000000_cockpit_a_project_schema đã apply.
//   - Backfill refCode (scripts/backfill-refcode.mjs) chạy TRƯỚC — vì script
//     này chỉ đọc Campaign.derivedRefCode, không tự parse (đảm bảo thứ tự
//     5 → 6 theo DATA_CONTRACT §7).
//
// Usage:
//   docker exec luckycrm_web node scripts/backfill-affiliate-offer-id.mjs --dry-run
//   docker exec luckycrm_web node scripts/backfill-affiliate-offer-id.mjs
//
// Output báo cáo:
//   scripts/reports/inv1-violations-<timestamp>.csv
//   (mỗi dòng: cid, workspaceId, so_ref, refCodes)

import { PrismaClient, Prisma } from '@prisma/client';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');

// Report directory (tách khỏi src/, không nằm trong repo tracked mặc định).
const REPORT_DIR = resolve(__dirname, 'reports');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const REPORT_PATH = resolve(REPORT_DIR, `inv1-violations-${stamp}.csv`);

async function main() {
  console.log(`project-cockpit A · backfill affiliateOfferId ${DRY_RUN ? '[DRY RUN]' : '[LIVE]'}\n`);

  // ─── Bảng TRƯỚC ────────────────────────────────────────────────────
  const totalCids = await prisma.googleAdsAccount.count();
  const beforeSet = await prisma.googleAdsAccount.count({ where: { affiliateOfferId: { not: null } } });
  const beforeNull = totalCids - beforeSet;
  console.log('─── TRƯỚC ─────────────────────────────────');
  console.log(`  tổng CID                  : ${totalCids}`);
  console.log(`  affiliateOfferId đã set   : ${beforeSet}`);
  console.log(`  affiliateOfferId = NULL   : ${beforeNull}`);
  console.log('');

  // ─── Aggregate refCode từ Campaign theo CID ────────────────────────
  // Chỉ xét CID có ít nhất một campaign có derivedRefCode NOT NULL.
  // Cấu trúc: raw SQL để lấy Set(refCodes) per (accountId, workspaceId).
  const rows = await prisma.$queryRaw`
    SELECT a."id"          AS "accountId",
           a."cid"         AS cid,
           a."workspaceId" AS "workspaceId",
           ARRAY_AGG(DISTINCT c."derivedRefCode") AS "refCodes"
    FROM "GoogleAdsAccount" a
    JOIN "Campaign" c ON c."accountId" = a."id"
    WHERE c."derivedRefCode" IS NOT NULL
    GROUP BY a."id", a."cid", a."workspaceId"
  `;

  const violations = []; // [{cid, workspaceId, so_ref, refCodes}]
  const singleRefRows = []; // [{accountId, workspaceId, refCode}]
  const unresolvedRows = []; // [{cid, workspaceId, refCode, reason}]

  for (const r of rows) {
    const refs = (r.refCodes || []).filter((x) => x != null);
    if (refs.length === 0) continue;
    if (refs.length > 1) {
      violations.push({
        cid: r.cid,
        workspaceId: r.workspaceId,
        so_ref: refs.length,
        refCodes: refs.join('|'),
      });
      continue;
    }
    singleRefRows.push({ accountId: r.accountId, cid: r.cid, workspaceId: r.workspaceId, refCode: refs[0] });
  }

  console.log(`Aggregate xong: ${rows.length} CID có ít nhất 1 campaign có refCode`);
  console.log(`  đúng 1 ref  : ${singleRefRows.length}`);
  console.log(`  >1 ref (INV-1 vi phạm) : ${violations.length}`);
  console.log('');

  // ─── Resolve refCode → AffiliateOffer (con) id ─────────────────────
  // Ref-level = AffiliateOffer có parentOfferId IS NOT NULL, khớp
  // (workspaceId, refCode). Nếu có nhiều hàng khớp — không thể xảy ra do
  // @@unique([workspaceId, landingDomain, refCode]) — nhưng thủ vẫn phòng.
  let updated = 0;
  let unresolved = 0;
  for (const row of singleRefRows) {
    const candidates = await prisma.affiliateOffer.findMany({
      where: {
        workspaceId: row.workspaceId,
        refCode: row.refCode,
        parentOfferId: { not: null },
      },
      select: { id: true, landingDomain: true },
    });
    if (candidates.length === 0) {
      unresolved++;
      unresolvedRows.push({
        cid: row.cid,
        workspaceId: row.workspaceId,
        refCode: row.refCode,
        reason: 'no_ref_row_for_workspace',
      });
      continue;
    }
    if (candidates.length > 1) {
      // Nhiều domain cùng refCode trong 1 workspace — cần xử tay.
      unresolved++;
      unresolvedRows.push({
        cid: row.cid,
        workspaceId: row.workspaceId,
        refCode: row.refCode,
        reason: `multiple_domains_same_ref:${candidates.map((c) => c.landingDomain).join('|')}`,
      });
      continue;
    }
    if (!DRY_RUN) {
      await prisma.googleAdsAccount.update({
        where: { id: row.accountId },
        data: { affiliateOfferId: candidates[0].id },
      });
    }
    updated++;
  }

  // ─── Bảng SAU ──────────────────────────────────────────────────────
  const afterSet = await prisma.googleAdsAccount.count({ where: { affiliateOfferId: { not: null } } });
  const afterNull = totalCids - afterSet;
  console.log('─── SAU ───────────────────────────────────');
  console.log(`  affiliateOfferId đã set   : ${afterSet}  (Δ ${afterSet - beforeSet})`);
  console.log(`  affiliateOfferId = NULL   : ${afterNull}  (Δ ${afterNull - beforeNull})`);
  console.log('─── SUMMARY ───────────────────────────────');
  console.log(`  updated (đúng 1 ref, resolve OK)     : ${updated}  ${DRY_RUN ? '(dry-run, không ghi)' : ''}`);
  console.log(`  unresolved (không match AffiliateOffer con) : ${unresolved}`);
  console.log(`  INV-1 vi phạm (bỏ qua)               : ${violations.length}`);
  console.log('');

  // ─── Xuất báo cáo ──────────────────────────────────────────────────
  if (violations.length > 0 || unresolvedRows.length > 0) {
    if (!existsSync(REPORT_DIR)) mkdirSync(REPORT_DIR, { recursive: true });
    const lines = [];
    lines.push('kind,cid,workspaceId,so_ref,refCodes,reason');
    for (const v of violations) {
      lines.push(`INV1_VIOLATION,${csv(v.cid)},${v.workspaceId},${v.so_ref},${csv(v.refCodes)},`);
    }
    for (const u of unresolvedRows) {
      lines.push(`UNRESOLVED,${csv(u.cid)},${u.workspaceId},1,${csv(u.refCode)},${csv(u.reason)}`);
    }
    writeFileSync(REPORT_PATH, lines.join('\n') + '\n', 'utf8');
    console.log(`📄 báo cáo → ${REPORT_PATH}`);
  } else {
    console.log('✅ không có vi phạm INV-1 và không có ref không resolve được — kỳ vọng D3.');
  }

  // ─── Guard theo DATA_CONTRACT (Jason): vi phạm INV-1 → DỪNG báo cáo ──
  // Script không tự abort process (idempotent) nhưng exit code khác 0 để
  // CI/deploy chặn. Test tay có thể inspect file report.
  if (violations.length > 0) {
    console.log('');
    console.log('🟥 CÓ VI PHẠM INV-1 — chờ Jason quyết. Xem báo cáo. KHÔNG tự pro-rata.');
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
