// Dashboard v1 Phase A (2026-08-04) · One-shot backfill Campaign.derivedRefCode.
// project-cockpit Phase A (2026-08-09) — mở rộng theo DATA_CONTRACT §3:
//   - 10 tên param (thêm via/sca_ref/fpr/ps_partner_key/irclickid)
//   - Heuristic hạng 3: nếu URL không match hạng 1-2, dò param LẠ trùng với
//     refCode đã biết của CHÍNH DOMAIN đó (từ AffiliateOffer.refCode).
//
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
// Post-run summary: { scanned, matched, matchedHeuristic, updated, skipped }
// và bảng TRƯỚC/SAU (candidate NULL → còn NULL) theo DATA_CONTRACT §3.

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const BATCH_SIZE = 500;

// ─── Inline mirror of src/lib/dashboard/scale-ngang.ts parseRefCode ────
// Scripts are .mjs (Node ESM) — importing TS source would require a build
// step. Mirror keeps the script self-contained + testable in isolation.
// 🟥 Nếu chỉnh danh sách tham số bên TS thì PHẢI đồng bộ ở đây — có test
// `tests/dash-v1-parser.test.mjs` bám danh sách này (đang mirror cùng nội dung).

const REF_PARAM_KEYS = [
  'ref',
  'refCode',
  'aff',
  'a_aid',
  'via',
  'sca_ref',
  'fpr',
  'ps_partner_key',
  'irclickid',
  'utm_source',
];
const REF_PARAM_KEYS_LOWER = new Set(REF_PARAM_KEYS.map((k) => k.toLowerCase()));
const PATH_PATTERNS = [/\/ref\/([^\/\?#]+)/i, /\/r\/([^\/\?#]+)/i];
const REF_CODE_MAX_LENGTH = 64;

function parseUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  try { return new URL(trimmed); } catch { return null; }
}

function parseRefCodeFromUrl(url) {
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

function parseRefCode(input) {
  const url = parseUrl(input);
  return url ? parseRefCodeFromUrl(url) : null;
}

function parseRefCodeWithHeuristic(input, knownLower) {
  const url = parseUrl(input);
  if (!url) return null;
  const direct = parseRefCodeFromUrl(url);
  if (direct) return direct;
  if (!knownLower || knownLower.size === 0) return null;
  for (const [k, v] of url.searchParams) {
    if (!v) continue;
    if (REF_PARAM_KEYS_LOWER.has(k.toLowerCase())) continue;
    const trimmed = v.trim();
    if (!trimmed) continue;
    if (knownLower.has(trimmed.toLowerCase())) return truncate(trimmed);
  }
  return null;
}

function truncate(v) {
  return v.length > REF_CODE_MAX_LENGTH ? v.slice(0, REF_CODE_MAX_LENGTH) : v;
}

// URL → normalized domain (lowercase, no `www.`). Đồng nhất với luật chuẩn hoá
// domain ở DATA_CONTRACT §2 (E · Website).
function domainOfUrl(input) {
  const url = parseUrl(input);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  return host.startsWith('www.') ? host.slice(4) : host;
}

// Cache Set of known refCodes per domain (workspace-scoped join).
// Domain lookup: SELECT refCode FROM AffiliateOffer WHERE LOWER(landingDomain)
// khớp domain của URL (bỏ www.), refCode NOT NULL, dedup case-insensitive.
async function loadKnownRefsByDomain() {
  const rows = await prisma.affiliateOffer.findMany({
    where: { refCode: { not: null }, landingDomain: { not: '' } },
    select: { landingDomain: true, refCode: true },
  });
  const map = new Map();
  for (const r of rows) {
    if (!r.landingDomain || !r.refCode) continue;
    const dom = r.landingDomain.toLowerCase().replace(/^www\./, '');
    if (!map.has(dom)) map.set(dom, new Set());
    map.get(dom).add(r.refCode.toLowerCase());
  }
  return map;
}

// ─── Main ──────────────────────────────────────────────────────────────

async function main() {
  const startMs = Date.now();
  console.log(`Dashboard v1 · backfill-refcode ${DRY_RUN ? '[DRY RUN]' : '[LIVE]'}\n`);

  // ─── Bảng TRƯỚC ────────────────────────────────────────────────────
  const beforeCandidate = await prisma.campaign.count({
    where: { derivedRefCode: null, finalUrls: { not: null } },
  });
  const beforeTotal = await prisma.campaign.count();
  const beforeNull = await prisma.campaign.count({ where: { derivedRefCode: null } });
  console.log('─── TRƯỚC ─────────────────────────────────');
  console.log(`  tổng Campaign         : ${beforeTotal}`);
  console.log(`  derivedRefCode = NULL : ${beforeNull}`);
  console.log(`  candidate (NULL + finalUrls) : ${beforeCandidate}`);
  console.log('');

  if (beforeCandidate === 0) {
    console.log('Không có candidate để backfill.');
    return;
  }

  // Chuẩn bị heuristic map (chỉ load 1 lần).
  console.log('Đang nạp knownRefsByDomain cho heuristic hạng 3…');
  const knownRefsByDomain = await loadKnownRefsByDomain();
  console.log(`  domains có refCode đã biết: ${knownRefsByDomain.size}\n`);

  let scanned = 0;
  let matched = 0;
  let matchedDirect = 0;
  let matchedHeuristic = 0;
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
      let rc = parseRefCode(row.finalUrls);
      let viaHeuristic = false;
      if (!rc) {
        const dom = domainOfUrl(row.finalUrls);
        const known = dom ? knownRefsByDomain.get(dom) : null;
        if (known && known.size > 0) {
          rc = parseRefCodeWithHeuristic(row.finalUrls, known);
          if (rc) viaHeuristic = true;
        }
      }
      if (!rc) {
        skipped++;
        continue;
      }
      matched++;
      if (viaHeuristic) matchedHeuristic++; else matchedDirect++;
      if (!DRY_RUN) {
        await prisma.campaign.update({
          where: { id: row.id },
          data: { derivedRefCode: rc },
        });
        updated++;
      }
    }
    cursorId = batch[batch.length - 1].id;
    process.stdout.write(
      `  scanned=${scanned}  matched=${matched} (direct=${matchedDirect} heuristic=${matchedHeuristic})  updated=${updated}  skipped=${skipped}\r`,
    );
  }

  // ─── Bảng SAU ──────────────────────────────────────────────────────
  const afterCandidate = await prisma.campaign.count({
    where: { derivedRefCode: null, finalUrls: { not: null } },
  });
  const afterNull = await prisma.campaign.count({ where: { derivedRefCode: null } });
  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\n\nDone in ${elapsed}s`);
  console.log('─── SAU ───────────────────────────────────');
  console.log(`  derivedRefCode = NULL : ${afterNull}  (Δ ${afterNull - beforeNull})`);
  console.log(`  candidate còn NULL    : ${afterCandidate}  (Δ ${afterCandidate - beforeCandidate})`);
  console.log('─── SUMMARY ───────────────────────────────');
  console.log(`  scanned          : ${scanned}`);
  console.log(`  matched (total)  : ${matched}`);
  console.log(`    ├─ direct      : ${matchedDirect}  (query param / path)`);
  console.log(`    └─ heuristic   : ${matchedHeuristic}  (param lạ, giá trị trùng ref biết)`);
  console.log(`  updated          : ${updated}  ${DRY_RUN ? '(skipped — dry run)' : ''}`);
  console.log(`  skipped          : ${skipped}  (finalUrls present nhưng không match)`);
}

main()
  .then(async () => { await prisma.$disconnect(); })
  .catch(async (err) => {
    console.error('BACKFILL FAILED:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
