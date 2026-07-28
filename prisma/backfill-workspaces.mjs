// Phase 33: Backfill default workspace + memberships + workspaceId on existing rows
// Idempotent — chạy nhiều lần OK
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  console.log('→ Phase 33 backfill: workspace membership');

  const existing = await prisma.workspace.findFirst({ where: { slug: 'default' } });
  let workspace = existing;
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: { slug: 'default', name: 'Default workspace', planTier: 'STANDARD' },
    });
    console.log('  created workspace id=' + workspace.id);
  } else {
    console.log('  workspace exists id=' + workspace.id);
  }

  const users = await prisma.user.findMany({ select: { id: true, email: true, role: true } });
  for (const u of users) {
    const has = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: u.id, workspaceId: workspace.id } } });
    if (!has) {
      await prisma.membership.create({
        data: { userId: u.id, workspaceId: workspace.id, role: u.role, isDefault: true },
      });
      console.log('  membership +', u.email);
    }
  }

  const upAccounts = await prisma.googleAdsAccount.updateMany({ where: { workspaceId: null }, data: { workspaceId: workspace.id } });
  const upProjects = await prisma.project.updateMany({ where: { workspaceId: null }, data: { workspaceId: workspace.id } });
  const upEmployees = await prisma.employee.updateMany({ where: { workspaceId: null }, data: { workspaceId: workspace.id } });
  console.log(`  backfilled: accounts=${upAccounts.count} projects=${upProjects.count} employees=${upEmployees.count}`);
  console.log('✓ done');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
