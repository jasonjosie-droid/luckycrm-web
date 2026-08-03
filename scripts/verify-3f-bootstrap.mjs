// go-live-3f X3 (2026-08-03): verify + provision Khoa/SYSTEM identity trên prod.
// Read-only by default. Pass --fix để auto-provision missing pieces.
//
// Usage on droplet:
//   docker compose exec webapp node scripts/verify-3f-bootstrap.mjs
//   docker compose exec webapp node scripts/verify-3f-bootstrap.mjs --fix

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const args = process.argv.slice(2);
const FIX = args.includes('--fix');
const KHOA_EMAIL = process.env.KHOA_EMAIL || 'duykhoakimnga@gmail.com';
const LEGACY_ADMIN_EMAIL = 'owner@luckycrm.local';

function pass(msg) { console.log(`  ✓ ${msg}`); }
function warn(msg) { console.log(`  ⚠ ${msg}`); }
function fail(msg) { console.log(`  ✗ ${msg}`); }
function head(msg) { console.log(`\n▶ ${msg}`); }

async function main() {
  console.log(`go-live-3f bootstrap verify — ${FIX ? 'FIX MODE' : 'READ-ONLY'}\n`);
  console.log(`Target Khoa email: ${KHOA_EMAIL}`);

  // 1. system-root workspace
  head('Workspace system-root');
  const root = await prisma.workspace.findUnique({ where: { slug: 'system-root' } });
  if (!root) {
    fail('workspace slug=system-root MISSING — abort. Chưa apply migration workspace_golive_p1a?');
    process.exit(1);
  }
  pass(`id=${root.id} name="${root.name}" status=${root.status}`);

  // 2. Khoa User row
  head('Khoa User');
  let khoa = await prisma.user.findUnique({ where: { email: KHOA_EMAIL } });
  const legacy = await prisma.user.findUnique({ where: { email: LEGACY_ADMIN_EMAIL } });

  if (!khoa && legacy) {
    warn(`Chỉ tồn tại legacy '${LEGACY_ADMIN_EMAIL}' — cần rename sang '${KHOA_EMAIL}'`);
    if (FIX) {
      khoa = await prisma.user.update({
        where: { id: legacy.id },
        data: { email: KHOA_EMAIL, name: 'Khoa', isSystem: true, emailVerified: true },
      });
      pass(`renamed legacy → ${KHOA_EMAIL}, isSystem=true, emailVerified=true`);
    } else {
      warn('Chạy --fix để rename tự động');
    }
  } else if (!khoa && !legacy) {
    fail(`Không có Khoa User row. Đăng ký qua UI /signup + verify OTP trước, hoặc dùng --fix để tạo (cần SEED_KHOA_PASSWORD env)`);
    if (FIX) {
      const bcrypt = (await import('bcryptjs')).default;
      const pw = process.env.SEED_KHOA_PASSWORD;
      if (!pw) { fail('SEED_KHOA_PASSWORD env required để tạo user mới'); process.exit(1); }
      khoa = await prisma.user.create({
        data: {
          email: KHOA_EMAIL, name: 'Khoa', passwordHash: await bcrypt.hash(pw, 10),
          role: 'FOUNDER', isSystem: true, emailVerified: true, status: 'ACTIVE',
        },
      });
      pass(`tạo Khoa User id=${khoa.id}`);
    }
  } else {
    pass(`id=${khoa.id} email=${khoa.email} name=${khoa.name} isSystem=${khoa.isSystem} emailVerified=${khoa.emailVerified}`);
    if (!khoa.isSystem) {
      warn('isSystem=false — cần set true để step-up MASTERMIND');
      if (FIX) {
        await prisma.user.update({ where: { id: khoa.id }, data: { isSystem: true } });
        pass('set isSystem=true');
      }
    }
    if (!khoa.emailVerified) {
      warn('emailVerified=false — login sẽ block');
      if (FIX) {
        await prisma.user.update({ where: { id: khoa.id }, data: { emailVerified: true } });
        pass('set emailVerified=true');
      }
    }
  }

  if (!khoa) { fail('không tiếp được vì thiếu Khoa User'); process.exit(1); }

  // 3. Khoa Membership at system-root
  head('Khoa Membership @ system-root');
  const m = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: khoa.id, workspaceId: root.id } },
  });
  if (!m) {
    warn('Chưa có membership ở system-root');
    if (FIX) {
      const created = await prisma.membership.create({
        data: { userId: khoa.id, workspaceId: root.id, role: 'FOUNDER', canViewTeam: true, isDefault: true },
      });
      pass(`tạo membership id=${created.id} role=FOUNDER isDefault=true`);
    }
  } else {
    pass(`role=${m.role} canViewTeam=${m.canViewTeam} isDefault=${m.isDefault}`);
    if (m.role !== 'FOUNDER' && m.role !== 'OWNER') {
      warn(`role không phải FOUNDER/OWNER — không tạo được workspace mới`);
      if (FIX) {
        await prisma.membership.update({ where: { id: m.id }, data: { role: 'FOUNDER' } });
        pass('set role=FOUNDER');
      }
    }
  }

  // 4. Khoa Employee @ system-root
  head('Khoa Employee @ system-root');
  const emp = await prisma.employee.findFirst({
    where: { workspaceId: root.id, userId: khoa.id },
  });
  if (!emp) {
    warn('Chưa có Employee row cho Khoa ở system-root (attendance/tasks self không hoạt động)');
    if (FIX) {
      const created = await prisma.employee.create({
        data: {
          workspaceId: root.id, userId: khoa.id, name: 'Khoa',
          email: khoa.email, role: 'FOUNDER', status: 'ACTIVE', currency: 'VND',
        },
      });
      pass(`tạo Employee id=${created.id}`);
    }
  } else {
    pass(`id=${emp.id} role=${emp.role} status=${emp.status}`);
  }

  // 5. Enumerate active workspaces + memberships
  head('State snapshot');
  const [wsCount, userCount, empCount, powerGrants] = await Promise.all([
    prisma.workspace.count({ where: { status: 'ACTIVE' } }),
    prisma.user.count({ where: { status: 'ACTIVE' } }),
    prisma.employee.count({ where: { status: 'ACTIVE' } }),
    prisma.founderPowerGrant.count(),
  ]);
  console.log(`  workspaces=${wsCount}  users=${userCount}  employees=${empCount}  founderPowerGrants=${powerGrants}`);

  const workspaces = await prisma.workspace.findMany({
    where: { status: 'ACTIVE' },
    select: {
      id: true, slug: true, name: true,
      _count: { select: { memberships: true, googleAdsAccounts: true, employees: true, founderPowers: true } },
    },
    orderBy: { id: 'asc' },
  });
  for (const w of workspaces) {
    console.log(`  ws#${w.id} slug=${w.slug} name="${w.name}" · ${w._count.memberships}m · ${w._count.googleAdsAccounts}cid · ${w._count.employees}emp · ${w._count.founderPowers}powers`);
  }

  console.log('\nDone.');
  if (!FIX) console.log('Rerun với --fix để auto-provision missing pieces.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
