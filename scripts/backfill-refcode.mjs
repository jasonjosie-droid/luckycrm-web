// Dashboard v1 Phase A (2026-08-04) · One-shot backfill Campaign.derivedRefCode.
// Parse finalUrls for every Campaign where derivedRefCode IS NULL AND finalUrls
// IS NOT NULL. Idempotent — safe to re-run.
//
// Usage on droplet:
//   docker exec luckycrm_web node scripts/backfill-refcode.mjs
//   docker exec luckycrm_web node scripts/backfill-refcode.mjs --dry-run
//
// Also runnable locally against dev DB:
//   node scripts/backfill-refcode.mjs
//
// Post-run summary: { scanned, matched, updated, skipped }.

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const BATCH_SIZE = 500;

// ─── Inline mirror of src/lib/dashboard/scale-ngang.ts parseRefCode ────
// Scripts are .mjs (Node ESM) — importing TS source would require a build
// step. Mirror keeps the script self-contained + testable in isolation.

const REF_PARAM_KEYS = ['ref', 'refCode', 'aff', 'a_aid', 'utm_source'];
const PATH_PATTERNS = [/\/ref\/([^\/\?#]+)/i, /\/r\/([^\/\?#]+)/i];
const REF_CODE_MAX_LENGTH = 64;

function parseRefCode(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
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

function truncate(v) {
  return v.length > REF_CODE_MAX_LENGTH ? v.slice(0, REF_CODE_MAX_LENGTH) : v;
}

// ─── Main ──────────────────────────────────────────────────────────────

async function main() {
  const startMs = Date.now();
  console.log(`Dashboard v1 · backfill-refcode ${DRY_RUN ? '[DRY RUN]' : '[LIVE]'}\n`);

  const totalNull = await prisma.campaign.count({
    where: { derivedRefCode: null, finalUrls: { not: null } },
  });
  console.log(`Candidate rows (derivedRefCode NULL + finalUrls present): ${totalNull}`);
  if (totalNull === 0) {
    console.log('Nothing to backfill.');
    return { scanned: 0, matched: 0, updated: 0, skipped: 0 };
  }

  let scanned = 0;
  let matched = 0;
  let updated = 0;
  let skipped = 0;

  // Cursor pagination via id to avoid OFFSET-drift.
  let cursorId = 0;
  while (true) {
    const batch = await prisma.campaign.findMany({
      where: {
        id: { gt: cursorId },
        derivedRefCode: null,
        finalUrls: { not: null },
      },
      select: { id: true, finalUrls: true },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
    });
    if (batch.length === 0) break;

    for (const row of batch) {
      scanned++;
      const rc = parseRefCode(row.finalUrls);
      if (!rc) {
        skipped++;
        continue;
      }
      matched++;
      if (!DRY_RUN) {
        await prisma.campaign.update({
          where: { id: row.id },
          data: { derivedRefCode: rc },
        });
        updated++;
      }
    }
    cursorId = batch[batch.length - 1].id;
    process.stdout.write(`  scanned=${scanned}  matched=${matched}  updated=${updated}  skipped=${skipped}\r`);
  }

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\n\nDone in ${elapsed}s`);
  console.log(`  scanned : ${scanned}`);
  console.log(`  matched : ${matched}  (finalUrls yielded a refCode)`);
  console.log(`  updated : ${updated}  ${DRY_RUN ? '(skipped — dry run)' : ''}`);
  console.log(`  skipped : ${skipped}  (finalUrls present but no variant matched)`);
  return { scanned, matched, updated, skipped };
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (err) => {
    console.error('BACKFILL FAILED:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
