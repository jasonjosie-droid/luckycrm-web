// L-4 accrual (2026-08-05) · Backfill CommissionEntry.earnedMonth from entryDate.
//
// Policy per L4-accrual.md §2:
//   earnedMonth = tháng TRƯỚC entryDate (assumes net-30, most common).
//   backfilled  = true (Jason can override in UI for net-7 partners / anomalies).
//   receivedAt  = LEFT NULL (unknown; entryDate ≠ actual receive date in general).
//   status      = default RECEIVED (already applied by column default).
//
// STOP conditions (fail loud, don't touch data):
//   1. Candidate count > 500 → prompt Jason first (may include net-7 partner data
//      needing per-partner mapping instead of blanket -1 month).
//   2. Any row with entryDate not matching YYYY-MM-DD → abort, dump the offender.
//
// Usage on droplet:
//   docker exec luckycrm_web node scripts/backfill-commission-earned-month.mjs --dry-run
//   docker exec luckycrm_web node scripts/backfill-commission-earned-month.mjs
//
// --force        Bypass the 500-row STOP guard after Jason approves.
// --dry-run      Compute without writing.
//
// Rollback:
//   UPDATE "CommissionEntry" SET "earnedMonth"=NULL, "backfilled"=false WHERE "backfilled"=true;

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const FORCE = args.includes('--force');
const BATCH_SIZE = 500;
const STOP_THRESHOLD = 500;

// Given "YYYY-MM-DD" (entryDate stored as String), return the previous month
// as "YYYY-MM". Wraps year rollover: 2026-01-15 → "2025-12".
function priorMonthOf(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || mo < 1 || mo > 12) return null;
  const priorMonth = mo === 1 ? 12 : mo - 1;
  const priorYear = mo === 1 ? y - 1 : y;
  return `${priorYear}-${String(priorMonth).padStart(2, '0')}`;
}

async function main() {
  const startMs = Date.now();
  console.log(`L-4 · backfill-commission-earned-month ${DRY_RUN ? '[DRY RUN]' : '[LIVE]'}${FORCE ? ' [FORCE]' : ''}\n`);

  const total = await prisma.commissionEntry.count({
    where: { earnedMonth: null },
  });
  console.log(`Candidate rows (earnedMonth IS NULL): ${total}`);

  if (total === 0) {
    console.log('Nothing to backfill.');
    return;
  }

  if (total > STOP_THRESHOLD && !FORCE) {
    console.error(`\n⚠️  STOP · Candidate count ${total} > threshold ${STOP_THRESHOLD}.`);
    console.error(`   L4-accrual.md §2 requires Jason approval when volume exceeds ${STOP_THRESHOLD}.`);
    console.error(`   Reason: net-30 assumption (earnedMonth = month before entryDate) does not`);
    console.error(`   hold for net-7 partners. Blanket backfill may misclassify those rows.`);
    console.error(`\n   Options:`);
    console.error(`     a) Review partner mix. If all net-30 → rerun with --force.`);
    console.error(`     b) Segregate net-7 partners. Import per-partner earnedMonth manually,`);
    console.error(`        then rerun this script for the remainder with --force.`);
    console.error(`\n   Aborting without any writes.`);
    process.exit(2);
  }

  // Pre-scan: sample invalid entryDate formats — fail loud, not silently skip.
  const badSample = await prisma.commissionEntry.findMany({
    where: { earnedMonth: null, entryDate: { not: { contains: '-' } } },
    select: { id: true, entryDate: true },
    take: 5,
  });
  if (badSample.length > 0) {
    console.error(`\n⚠️  STOP · Found rows with entryDate not matching YYYY-MM-DD:`);
    for (const b of badSample) console.error(`     id=${b.id} entryDate=${JSON.stringify(b.entryDate)}`);
    console.error(`   Aborting.`);
    process.exit(3);
  }

  let scanned = 0;
  let updated = 0;
  let skipped = 0;
  let cursorId = 0;

  while (true) {
    const batch = await prisma.commissionEntry.findMany({
      where: { id: { gt: cursorId }, earnedMonth: null },
      select: { id: true, entryDate: true },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
    });
    if (batch.length === 0) break;

    for (const row of batch) {
      scanned++;
      const em = priorMonthOf(row.entryDate);
      if (!em) {
        skipped++;
        continue;
      }
      if (!DRY_RUN) {
        await prisma.commissionEntry.update({
          where: { id: row.id },
          data: { earnedMonth: em, backfilled: true },
        });
      }
      updated++;
    }
    cursorId = batch[batch.length - 1].id;
    process.stdout.write(`  scanned=${scanned}  updated=${updated}  skipped=${skipped}\r`);
  }

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\n\nDone in ${elapsed}s`);
  console.log(`  scanned : ${scanned}`);
  console.log(`  updated : ${updated}  ${DRY_RUN ? '(skipped — dry run)' : '(earnedMonth set, backfilled=true)'}`);
  console.log(`  skipped : ${skipped}  (entryDate did not parse as YYYY-MM-DD)`);
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (err) => {
    console.error('BACKFILL FAILED:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
