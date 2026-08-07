// money-backlog · M7 (2026-08-07) · Backfill feesBreakdownJson JSON-null → SQL NULL.
//
// Rationale:
//   Prisma với field `Json?` khi truyền JS `null` (không phải `Prisma.DbNull`) sẽ
//   ghi giá trị `'null'::jsonb` (một giá trị JSON hợp lệ, KHÔNG phải SQL NULL).
//   Hệ quả đã đo trên prod 2026-08-07:
//     SELECT jsonb_typeof("feesBreakdownJson") … GROUP BY 1
//       null   | 39   ← LỖI, đang tăng (19 → 39 trong ~1 giờ)
//       array  | 16   ← đúng
//   Các câu SQL dùng `WHERE feesBreakdownJson IS NOT NULL` đếm nhầm 39 hàng rỗng
//   thành "có dữ liệu", và `jsonb_array_length()` báo lỗi khi gặp null-jsonb.
//   Vá code (sync-upsert.ts) đổi sang `Prisma.DbNull`; script này dọn dữ liệu cũ.
//
// Scope — DUY NHẤT 1 cột, 1 điều kiện:
//   "GoogleAdsAccount"."feesBreakdownJson"
//   WHERE jsonb_typeof("feesBreakdownJson") = 'null'
//   ⇒ Đổi sang SQL NULL (`UPDATE … SET "feesBreakdownJson" = NULL`).
//
// KHÔNG đụng:
//   - Cột nào khác (taxAmount / feeAmount / paymentThresholdAmount / …).
//   - Hàng có array giá trị thật (jsonb_typeof = 'array').
//
// Modes:
//   default (no flag)  DRY-RUN — in số hàng trước/sau, KHÔNG ghi.
//   --apply            LIVE — chuyển JSON null → SQL NULL. Idempotent.
//
// Idempotence:
//   Điều kiện `jsonb_typeof(…) = 'null'` đảm bảo chạy lần 2 sẽ chạm 0 hàng.
//
// Usage trên droplet (Jason chạy, KHÔNG tự chạy):
//   docker exec luckycrm_web node scripts/backfill-feesbreakdown-dbnull.mjs
//   docker exec luckycrm_web node scripts/backfill-feesbreakdown-dbnull.mjs --apply

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const MODE = APPLY ? 'APPLY' : 'DRY-RUN';

async function snapshot() {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT
      COALESCE(jsonb_typeof("feesBreakdownJson")::text, 'sql-null') AS kind,
      COUNT(*)::int AS n
    FROM "GoogleAdsAccount"
    GROUP BY 1
    ORDER BY 1
  `);
  return rows;
}

function fmtRows(label, rows) {
  console.log(label);
  for (const r of rows) {
    console.log(`  ${String(r.kind).padEnd(10)} ${String(r.n).padStart(6)}`);
  }
}

async function main() {
  const startMs = Date.now();
  console.log(`\nmoney-backlog · M7 · backfill-feesbreakdown-dbnull [${MODE}]\n`);

  fmtRows('BEFORE:', await snapshot());

  const [{ n: touchable }] = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*)::int AS n
    FROM "GoogleAdsAccount"
    WHERE jsonb_typeof("feesBreakdownJson") = 'null'
  `);

  console.log(`\nRows to convert (jsonb_typeof='null' → SQL NULL): ${touchable}`);

  if (MODE === 'DRY-RUN') {
    console.log('\n[DRY-RUN] No writes performed. Re-run with --apply to execute.');
    console.log(`Elapsed: ${Date.now() - startMs}ms\n`);
    return;
  }

  if (touchable === 0) {
    console.log(`\n[${MODE}] Nothing to do — DB already in target state (idempotent).`);
    console.log(`Elapsed: ${Date.now() - startMs}ms\n`);
    return;
  }

  console.log(`\n${MODE} writes:`);
  const changed = await prisma.$executeRawUnsafe(`
    UPDATE "GoogleAdsAccount"
    SET "feesBreakdownJson" = NULL
    WHERE jsonb_typeof("feesBreakdownJson") = 'null'
  `);
  console.log(`  UPDATE "GoogleAdsAccount"."feesBreakdownJson" — rows affected: ${changed}`);

  fmtRows('\nAFTER:', await snapshot());

  const [{ n: stillWrong }] = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*)::int AS n
    FROM "GoogleAdsAccount"
    WHERE jsonb_typeof("feesBreakdownJson") = 'null'
  `);
  if (stillWrong > 0) {
    console.error(`\nERROR: post-condition violated — vẫn còn ${stillWrong} hàng jsonb_typeof='null'.`);
    process.exit(1);
  }

  console.log(`\n[${MODE}] OK — invariant holds (0 hàng jsonb_typeof='null').`);
  console.log(`Elapsed: ${Date.now() - startMs}ms\n`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
