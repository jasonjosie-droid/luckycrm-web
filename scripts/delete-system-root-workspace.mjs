// K-WHITEWASH Block 5 · standalone deletion of the hidden system-root workspace.
//
// D469: the hidden `system-root` workspace and all its workspaceId-scoped data are
// DISPOSABLE (D079) — deleted, not preserved/normalized/renamed. D462 keeps the
// co-owner's REAL data; system-root is carved OUT as disposable.
//
// 🟥 This is a DESTRUCTIVE live-DB op. It is NOT wired into any auto-migration and
// is NOT run by the executor. Master runs it on prod manually, per-step, under
// Jason, AFTER a DB snapshot (D229 runnable command · D469 per-step window).
//
// Behaviour:
//   - DRY-RUN by default: prints per-relation row counts that WOULD be deleted,
//     runs the cross-workspace-FK safety scan, changes nothing.
//   - --apply: runs the safety scan, then deletes in one transaction (Restrict
//     blockers first, then workspace.delete() cascades the rest).
//   - Idempotent: if no `system-root` workspace exists, it is a clean no-op.
//
// 🟥 D469 GUARD: if a KEPT workspace holds a foreign key pointing INTO a
// system-root row (cross-tenant reference), STOP — do NOT cascade/SetNull kept
// data. Surface the offending rows to Jason instead.
//
// Usage on droplet:
//   docker compose exec webapp node scripts/delete-system-root-workspace.mjs
//   docker compose exec webapp node scripts/delete-system-root-workspace.mjs --apply

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const SLUG = process.env.SYSTEM_ROOT_SLUG || 'system-root';

// Every model carrying a direct `workspaceId`, as its Prisma client accessor.
// Used for dry-run counts. Every entry MUST have a scalar `workspaceId` column —
// this list is queried as `prisma[model].count({ where: { workspaceId } })`.
// Deletion itself relies on the explicit Restrict-blocker order below +
// workspace.delete() cascade (schema onDelete: Cascade).
// NOTE: CardAssignment is deliberately NOT here — it has no workspaceId column
// (card/employee-scoped). It is still removed on --apply: employee is in
// RESTRICT_ORDER (employee.deleteMany by workspaceId) and CardAssignment.employee
// is onDelete:Cascade, so it cascades. Adding a workspaceId-less model here would
// throw in the count loop (fixed 2026-09-24 · Block 5 HF · prod dry-run caught it).
const WS_SCOPED = [
  'membership', 'invite', 'lppToken', 'googleAdsAccount', 'employee', 'apiKey',
  'featureGrant', 'mailResource', 'department', 'founderPowerGrant', 'permission',
  'webhook', 'telegramConfig', 'scheduledReport', 'treasuryAccount',
  'treasuryTransfer', 'activityEvent', 'affiliateProfile', 'affiliateNetworkAccount',
  'offerProfileParticipation', 'refLink', 'affiliateOffer', 'gpmProfile',
  'prepaidCard', 'commissionEntry', 'expense', 'fundContribution',
  'custodyBalanceSnapshot', 'profitSplit', 'dailyRollup', 'dailyRollupByOffer',
  'accountStatementPeriod', 'trafficBatch', 'extensionDevice', 'taxonomy',
  'aiKeyRequest', 'enrichmentProviderKeyRequest', 'campaignTopup',
];

// Restrict-blockers, in the order they must be deleted BEFORE workspace.delete():
//   - treasuryTransfer / campaignTopup Restrict-reference TreasuryAccount
//     (they must go before the workspace cascade removes TreasuryAccount).
//   - employee / googleAdsAccount / apiKey / mailResource Restrict-reference the
//     Workspace itself (workspace.delete() cannot cascade through Restrict).
// Everything else (Cascade to workspace, and account/employee-scoped grandchildren
// via Cascade) is removed by the final workspace.delete().
const RESTRICT_ORDER = [
  'treasuryTransfer', 'campaignTopup',
  'employee', 'googleAdsAccount', 'apiKey', 'mailResource',
];

function banner(msg) { console.log(`\n▶ ${msg}`); }
function okLine(msg) { console.log(`  ✓ ${msg}`); }
function warnLine(msg) { console.log(`  ⚠ ${msg}`); }
function failLine(msg) { console.log(`  ✗ ${msg}`); }

async function crossWorkspaceGuard(rootId) {
  // The only cross-workspace FK vectors are SetNull references into workspace-scoped
  // AffiliateOffer / RefLink / OfferProfileParticipation rows. If a KEPT workspace
  // (workspaceId != rootId) references a system-root-owned one, deleting system-root
  // would SetNull kept data — D469 says STOP instead.
  const [offerIds, refLinkIds, partIds] = await Promise.all([
    prisma.affiliateOffer.findMany({ where: { workspaceId: rootId }, select: { id: true } }),
    prisma.refLink.findMany({ where: { workspaceId: rootId }, select: { id: true } }),
    prisma.offerProfileParticipation.findMany({ where: { workspaceId: rootId }, select: { id: true } }),
  ]);
  const oIds = offerIds.map((r) => r.id);
  const rIds = refLinkIds.map((r) => r.id);
  const pIds = partIds.map((r) => r.id);

  const violations = [];
  const check = async (label, model, where) => {
    const n = await prisma[model].count({ where });
    if (n > 0) violations.push(`${label}: ${n} row(s) in kept workspaces reference system-root`);
  };

  if (oIds.length || rIds.length) {
    await check('GoogleAdsAccount → offer/refLink', 'googleAdsAccount', {
      workspaceId: { not: rootId },
      OR: [{ affiliateOfferId: { in: oIds } }, { refLinkId: { in: rIds } }],
    });
  }
  if (rIds.length || pIds.length) {
    await check('CommissionEntry → refLink/participation', 'commissionEntry', {
      workspaceId: { not: rootId },
      OR: [{ refLinkId: { in: rIds } }, { participationId: { in: pIds } }],
    });
    await check('Expense → refLink/participation', 'expense', {
      workspaceId: { not: rootId },
      OR: [{ refLinkId: { in: rIds } }, { participationId: { in: pIds } }],
    });
    await check('CampaignTopup → refLink/participation', 'campaignTopup', {
      workspaceId: { not: rootId },
      OR: [{ refLinkId: { in: rIds } }, { participationId: { in: pIds } }],
    });
  }
  return violations;
}

async function main() {
  console.log(`system-root deletion — ${APPLY ? 'APPLY MODE' : 'DRY-RUN'}\n`);
  console.log(`Target slug: ${SLUG}`);

  const root = await prisma.workspace.findUnique({ where: { slug: SLUG } });
  if (!root) {
    okLine(`no workspace with slug=${SLUG} — nothing to delete (idempotent no-op).`);
    return;
  }
  console.log(`Found workspace id=${root.id} name="${root.name}" status=${root.status}`);

  // Per-relation counts (measured live · WR-04). Defensive: a WS_SCOPED entry
  // that lost its workspaceId column (schema drift) must NOT abort the whole
  // read-only dry-run — warn and skip it so the operator still sees the rest.
  banner('Row counts that WOULD be deleted (workspaceId-scoped)');
  let total = 0;
  const countSkipped = [];
  for (const model of WS_SCOPED) {
    if (typeof prisma[model]?.count !== 'function') {
      countSkipped.push(`${model} (no such Prisma model)`);
      continue;
    }
    try {
      const n = await prisma[model].count({ where: { workspaceId: root.id } });
      if (n > 0) console.log(`  ${model}: ${n}`);
      total += n;
    } catch (e) {
      countSkipped.push(`${model} (${e?.message?.split('\n')[0] || 'count failed'})`);
    }
  }
  console.log(`  ── direct workspaceId-scoped rows: ${total} (plus account/employee-scoped children via cascade)`);
  if (countSkipped.length) {
    warnLine(`count SKIPPED for ${countSkipped.length} model(s) — verify WS_SCOPED vs schema: ${countSkipped.join(' · ')}`);
  }

  // D469 cross-workspace FK guard
  banner('Cross-workspace FK safety scan (D469 GUARD)');
  const violations = await crossWorkspaceGuard(root.id);
  if (violations.length) {
    for (const v of violations) failLine(v);
    failLine('STOP: kept workspaces reference system-root rows. Do NOT delete — surface to Jason.');
    process.exit(2);
  }
  okLine('no kept workspace references system-root rows — safe to delete.');

  if (!APPLY) {
    console.log('\nDRY-RUN only. Re-run with --apply to execute (destructive · Jason per-step).');
    return;
  }

  banner('Deleting (transaction)');
  await prisma.$transaction(async (tx) => {
    for (const model of RESTRICT_ORDER) {
      const r = await tx[model].deleteMany({ where: { workspaceId: root.id } });
      okLine(`${model}: deleted ${r.count}`);
    }
    await tx.workspace.delete({ where: { id: root.id } });
    okLine(`workspace id=${root.id} deleted (cascade removed remaining children)`);
  });

  // Verify idempotent end-state
  const check = await prisma.workspace.findUnique({ where: { slug: SLUG } });
  if (check) { failLine('workspace still present after apply — investigate.'); process.exit(1); }
  okLine('verified: workspace gone. Second run would be a no-op.');
  console.log('\nDone.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
