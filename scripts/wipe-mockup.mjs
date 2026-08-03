// Surgical wipe of legacy mockup data (v1 seed) — 2026-07-29.
// Removes ONLY known-seed rows so real syncs from the extension survive.
// Safe to run repeatedly (idempotent).
//
// Usage on droplet:
//   docker exec luckycrm-web-1 node scripts/wipe-mockup.mjs
//   docker exec luckycrm-web-1 npx prisma db seed
//
// What gets wiped:
//   - 5 legacy seed CIDs (Kalclarke era) + all campaigns/metrics/alerts/links
//   - Legacy loginEmail 'demo.googleads@gmail.com'
//   - Legacy employees: Owner-only + Nguyen Van A / Tran Thi B / Le Van C
//   - Legacy projects: PRJ-A, PRJ-B, PRJ-C
//
// NOT touched: users, permissions, workspaces, real syncs, commission, offers.

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const LEGACY_CIDS = [
  '348-992-7562', // was Kalclarke
  '706-741-0433', // Mountain View Coffee
  '385-413-2903', // Han River Travel
  '679-459-0023', // Reef Apparel AU
  '957-744-0480', // Sai Gon EDU
];

const LEGACY_EMPLOYEE_EMAILS = [
  'nguyen.van.a@luckycrm.local',
  'tran.thi.b@luckycrm.local',
  'le.van.c@luckycrm.local',
];

const LEGACY_LOGIN_EMAILS = [
  'demo.googleads@gmail.com',
];

const LEGACY_PROJECT_CODES = ['PRJ-A', 'PRJ-B', 'PRJ-C'];

async function wipeAccountsAndChildren() {
  const accounts = await prisma.googleAdsAccount.findMany({
    where: { cid: { in: LEGACY_CIDS } },
    select: { id: true, cid: true, accountName: true },
  });
  if (accounts.length === 0) {
    console.log('  no legacy CIDs found');
    return;
  }
  const accountIds = accounts.map((a) => a.id);

  // Child rows in dependency order (Prisma onDelete cascade covers most but be explicit).
  const campaigns = await prisma.campaign.findMany({ where: { accountId: { in: accountIds } }, select: { id: true } });
  const campaignIds = campaigns.map((c) => c.id);

  if (campaignIds.length > 0) {
    await prisma.campaignDailyMetric.deleteMany({ where: { campaignId: { in: campaignIds } } });
    await prisma.campaignOfferMap.deleteMany({ where: { campaignId: { in: campaignIds } } });
  }
  await prisma.campaign.deleteMany({ where: { accountId: { in: accountIds } } });
  await prisma.billingSnapshot.deleteMany({ where: { accountId: { in: accountIds } } });
  await prisma.gpmProfileAccountLink.deleteMany({ where: { googleAdsAccountId: { in: accountIds } } });
  await prisma.gmailAccountAccess.deleteMany({ where: { googleAdsAccountId: { in: accountIds } } });
  await prisma.alert.deleteMany({ where: { relatedCid: { in: LEGACY_CIDS } } });
  await prisma.anomalyBaseline.deleteMany({ where: { accountId: { in: accountIds } } });
  await prisma.googleAdsAccount.deleteMany({ where: { id: { in: accountIds } } });

  console.log(`  wiped ${accounts.length} legacy CID${accounts.length !== 1 ? 's' : ''}:`);
  for (const a of accounts) console.log(`    · ${a.cid} — ${a.accountName || '(no name)'}`);
}

async function wipeLegacyLoginEmails() {
  const rows = await prisma.loginEmail.findMany({
    where: { loginEmail: { in: LEGACY_LOGIN_EMAILS } },
    select: { id: true, loginEmail: true },
  });
  if (rows.length === 0) { console.log('  no legacy loginEmails'); return; }
  const ids = rows.map((r) => r.id);
  await prisma.gpmProfileGmailLink.deleteMany({ where: { loginEmailId: { in: ids } } });
  await prisma.gmailAccountAccess.deleteMany({ where: { loginEmailId: { in: ids } } });
  // Any GoogleAdsAccount still referencing these emails? Clear their FK.
  await prisma.googleAdsAccount.updateMany({
    where: { loginEmailId: { in: ids } },
    data: { loginEmailId: null },
  });
  await prisma.loginEmail.deleteMany({ where: { id: { in: ids } } });
  console.log(`  wiped ${rows.length} legacy loginEmail: ${rows.map((r) => r.loginEmail).join(', ')}`);
}

async function wipeLegacyEmployees() {
  const emps = await prisma.employee.findMany({
    where: { email: { in: LEGACY_EMPLOYEE_EMAILS } },
    select: { id: true, name: true, email: true },
  });
  if (emps.length === 0) { console.log('  no legacy employees'); return; }
  const ids = emps.map((e) => e.id);

  // Cascade: nullify GoogleAdsAccount.assignedEmployeeId + Project.ownerEmployeeId
  await prisma.googleAdsAccount.updateMany({ where: { assignedEmployeeId: { in: ids } }, data: { assignedEmployeeId: null } });
  await prisma.project.updateMany({ where: { ownerEmployeeId: { in: ids } }, data: { ownerEmployeeId: null } });
  await prisma.loginEmail.updateMany({ where: { ownerEmployeeId: { in: ids } }, data: { ownerEmployeeId: null } });
  await prisma.gpmProfile.updateMany({ where: { ownerEmployeeId: { in: ids } }, data: { ownerEmployeeId: null } });

  // Delete children with cascade FKs
  // H10 fix: EmployeePermission table dropped by migration x1a_drop_permission_matrix
  // (2026-08-03). Attempting deleteMany on a non-existent Prisma model throws
  // TypeError and aborts the script mid-run, leaving employees in a half-cleaned
  // state (badges + xp gone, goals/attendance/payroll not touched). Line removed.
  await prisma.employeeBadge.deleteMany({ where: { employeeId: { in: ids } } });
  await prisma.xpLog.deleteMany({ where: { employeeId: { in: ids } } });
  await prisma.goal.deleteMany({ where: { employeeId: { in: ids } } });
  await prisma.attendanceRecord.deleteMany({ where: { employeeId: { in: ids } } });
  await prisma.payroll.deleteMany({ where: { employeeId: { in: ids } } });
  await prisma.task.updateMany({ where: { assignedEmployeeId: { in: ids } }, data: { assignedEmployeeId: null } });

  await prisma.employee.deleteMany({ where: { id: { in: ids } } });
  console.log(`  wiped ${emps.length} legacy employees: ${emps.map((e) => e.name).join(', ')}`);
}

async function wipeLegacyProjects() {
  const rows = await prisma.project.findMany({
    where: { code: { in: LEGACY_PROJECT_CODES } },
    select: { id: true, code: true, name: true },
  });
  if (rows.length === 0) { console.log('  no legacy projects'); return; }
  const ids = rows.map((r) => r.id);
  await prisma.googleAdsAccount.updateMany({ where: { projectId: { in: ids } }, data: { projectId: null } });
  await prisma.project.deleteMany({ where: { id: { in: ids } } });
  console.log(`  wiped ${rows.length} legacy projects: ${rows.map((r) => r.code).join(', ')}`);
}

async function wipeLegacyGpmProfiles() {
  // Legacy seed didn't create GpmProfiles by name in v1. Nothing to wipe by hard-coded name.
  // If v2 seed re-runs it will upsert new ones (aurora-01, stellar-02, ...).
  console.log('  (no legacy GpmProfile identifiers; v2 seed uses aurora-01/stellar-02/beacon-03/polaris-04)');
}

async function main() {
  console.log('Wipe legacy mockup — 2026-07-29 (safe, idempotent)');
  console.log('─ Legacy CIDs + campaigns + alerts + billing snapshots ─');
  await wipeAccountsAndChildren();
  console.log('─ Legacy loginEmail identities ─');
  await wipeLegacyLoginEmails();
  console.log('─ Legacy employees ─');
  await wipeLegacyEmployees();
  console.log('─ Legacy projects ─');
  await wipeLegacyProjects();
  console.log('─ Legacy GPM profiles ─');
  await wipeLegacyGpmProfiles();
  console.log('DONE. Run `npx prisma db seed` for new v2 mockup.');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
