// docs/BILLING_CANON.md §3 · Backfill payments to positive sign.
//
// Rationale:
//   Google Ads RPC TransactionsDetailsService/GetDetails returns root[17]
//   (paymentsTotal) as a NEGATIVE micros value. Before 2026-08-06 sync-upsert
//   stored it verbatim, so DB rows carry negative payments. Downstream code
//   is being migrated (2026-08-06 hotfix) to expect POSITIVE and treat
//   payments as an independent quantity from spend. This script brings legacy
//   rows in line with the new invariant.
//
// Scope — WHITELIST, exactly three columns:
//   - "GoogleAdsAccount"."paymentsTotal"       (native micros → unit)
//   - "GoogleAdsAccount"."paymentsTotalUsd"    (frozen USD)
//   - "AccountStatementPeriod"."paymentsTotal" (per-period archive)
//
// Do NOT touch:
//   - "GoogleAdsAccount"."balanceAmount" / "balanceAmountUsd" — the sign has
//     BUSINESS MEANING (negative = credit, positive = owed). abs() destroys
//     the distinction between prepaid credit and threshold debt. See BUG-3.
//   - Any other column.
//
// Modes:
//   default (no flag)  DRY-RUN — count rows, print plan, exit 0. No writes.
//   --apply            LIVE — flip negative payments to positive.
//   --revert           LIVE — inverse of --apply (flip positive to negative)
//                      for the same three columns. Emergency undo path.
//
// Idempotence:
//   --apply: only WHERE column < 0. Running twice touches 0 rows the 2nd time.
//   --revert: only WHERE column > 0.
//
// Usage on droplet:
//   docker exec luckycrm_web node scripts/backfill-payments-sign.mjs
//   docker exec luckycrm_web node scripts/backfill-payments-sign.mjs --apply
//   docker exec luckycrm_web node scripts/backfill-payments-sign.mjs --revert

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const REVERT = args.includes('--revert');

if (APPLY && REVERT) {
  console.error('ERROR: --apply and --revert are mutually exclusive.');
  process.exit(2);
}

const MODE = REVERT ? 'REVERT' : APPLY ? 'APPLY' : 'DRY-RUN';

// Whitelist. Never edit this array without re-reading BILLING_CANON §3 first.
const TARGETS = [
  { table: 'GoogleAdsAccount',        column: 'paymentsTotal' },
  { table: 'GoogleAdsAccount',        column: 'paymentsTotalUsd' },
  { table: 'AccountStatementPeriod',  column: 'paymentsTotal' },
];

async function countByRange(table, column) {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT
      COUNT(*)                              ::int AS total,
      COUNT(*) FILTER (WHERE "${column}" < 0) ::int AS neg,
      COUNT(*) FILTER (WHERE "${column}" > 0) ::int AS pos,
      COUNT(*) FILTER (WHERE "${column}" = 0) ::int AS zero,
      COUNT(*) FILTER (WHERE "${column}" IS NULL) ::int AS null_
    FROM "${table}"
  `);
  return rows[0];
}

function fmtRow(label, c) {
  const pad = (s, n) => String(s).padStart(n);
  return `  ${label.padEnd(38)} total=${pad(c.total,5)}  neg=${pad(c.neg,5)}  pos=${pad(c.pos,5)}  zero=${pad(c.zero,5)}  null=${pad(c.null_,5)}`;
}

async function main() {
  const startMs = Date.now();
  console.log(`\ndocs/BILLING_CANON.md §3 · backfill-payments-sign [${MODE}]\n`);

  // ── BEFORE snapshot ────────────────────────────────────────────────────
  console.log('BEFORE:');
  const before = [];
  for (const t of TARGETS) {
    const c = await countByRange(t.table, t.column);
    before.push({ ...t, ...c });
    console.log(fmtRow(`"${t.table}"."${t.column}"`, c));
  }

  const targetSign = REVERT ? '> 0' : '< 0';
  const totalTouchable = before.reduce(
    (s, r) => s + (REVERT ? r.pos : r.neg),
    0,
  );

  console.log(`\nRows that would be flipped (${targetSign}): ${totalTouchable}`);

  if (MODE === 'DRY-RUN') {
    console.log('\n[DRY-RUN] No writes performed. Re-run with --apply to execute.');
    console.log(`Elapsed: ${Date.now() - startMs}ms\n`);
    return;
  }

  if (totalTouchable === 0) {
    console.log(`\n[${MODE}] Nothing to do — DB already in target state (idempotent).`);
    console.log(`Elapsed: ${Date.now() - startMs}ms\n`);
    return;
  }

  // ── WRITE ──────────────────────────────────────────────────────────────
  console.log(`\n${MODE} writes:`);
  const writeResults = [];
  for (const t of TARGETS) {
    // APPLY:  neg → abs (positive). WHERE column < 0.
    // REVERT: pos → -abs (negative). WHERE column > 0.
    const setExpr = REVERT ? `-ABS("${t.column}")` : `ABS("${t.column}")`;
    const whereExpr = REVERT ? `"${t.column}" > 0` : `"${t.column}" < 0`;
    const sql = `UPDATE "${t.table}" SET "${t.column}" = ${setExpr} WHERE ${whereExpr}`;
    const changed = await prisma.$executeRawUnsafe(sql);
    writeResults.push({ ...t, changed });
    console.log(`  UPDATE "${t.table}"."${t.column}" — rows affected: ${changed}`);
  }

  // ── AFTER snapshot ─────────────────────────────────────────────────────
  console.log('\nAFTER:');
  for (const t of TARGETS) {
    const c = await countByRange(t.table, t.column);
    console.log(fmtRow(`"${t.table}"."${t.column}"`, c));
  }

  // ── Invariant check ────────────────────────────────────────────────────
  const stillWrong = [];
  for (const t of TARGETS) {
    const c = await countByRange(t.table, t.column);
    const bad = REVERT ? c.neg : c.pos;
    // After APPLY: no neg should remain (target sign is positive).
    // After REVERT: no pos should remain (target sign is negative).
    if (MODE === 'APPLY' && c.neg > 0) stillWrong.push({ ...t, remainingNeg: c.neg });
    if (MODE === 'REVERT' && c.pos > 0) stillWrong.push({ ...t, remainingPos: c.pos });
  }
  if (stillWrong.length > 0) {
    console.error('\nERROR: post-condition violated:');
    for (const s of stillWrong) console.error(' ', s);
    process.exit(1);
  }

  console.log(`\n[${MODE}] OK — invariant holds.`);
  console.log(`Elapsed: ${Date.now() - startMs}ms\n`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
