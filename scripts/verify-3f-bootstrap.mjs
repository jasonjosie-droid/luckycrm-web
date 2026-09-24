// go-live-3f X3 (2026-08-03): verify + provision the Khoa/FOUNDER identity.
// Read-only by default. Pass --fix để auto-provision missing pieces.
//
// K-WHITEWASH Block 5 (D458/D468/D469/D473): the hidden system-root workspace
// and the User.isSystem flag are gone. Elevated mode is now: any FOUNDER +
// per-user step-up 2FA (stepUpSecret), activated on demand at
// /settings/identity-reveal — no seeded flag, no hidden home workspace. So this
// script verifies the FOUNDER identity in a REAL workspace; it never creates a
// workspace/membership (that is a data decision), only flags what is missing.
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

  // 1. Khoa User row
  head('Khoa User');
  let khoa = await prisma.user.findUnique({ where: { email: KHOA_EMAIL } });
  const legacy = await prisma.user.findUnique({ where: { email: LEGACY_ADMIN_EMAIL } });

  if (!khoa && legacy) {
    warn(`Chỉ tồn tại legacy '${LEGACY_ADMIN_EMAIL}' — cần rename sang '${KHOA_EMAIL}'`);
    if (FIX) {
      khoa = await prisma.user.update({
        where: { id: legacy.id },
        data: { email: KHOA_EMAIL, name: 'Khoa', emailVerified: true },
      });
      pass(`renamed legacy → ${KHOA_EMAIL}, emailVerified=true`);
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
          role: 'FOUNDER', emailVerified: true, status: 'ACTIVE',
        },
      });
      pass(`tạo Khoa User id=${khoa.id} (chưa có membership — xem mục dưới)`);
    }
  } else {
    pass(`id=${khoa.id} email=${khoa.email} name=${khoa.name} emailVerified=${khoa.emailVerified}`);
    if (!khoa.emailVerified) {
      warn('emailVerified=false — login sẽ block');
      if (FIX) {
        await prisma.user.update({ where: { id: khoa.id }, data: { emailVerified: true } });
        pass('set emailVerified=true');
      }
    }
  }

  if (!khoa) { fail('không tiếp được vì thiếu Khoa User'); process.exit(1); }

  // 2. Khoa is a FOUNDER in a real workspace (elevated mode requires FOUNDER · D468)
  head('Khoa FOUNDER membership (real workspace)');
  const memberships = await prisma.membership.findMany({
    where: { userId: khoa.id },
    select: { role: true, isDefault: true, workspace: { select: { id: true, slug: true, name: true, status: true } } },
    orderBy: [{ isDefault: 'desc' }],
  });
  const founderMemberships = memberships.filter((m) => m.role === 'FOUNDER' || m.role === 'OWNER');
  if (memberships.length === 0) {
    warn('Khoa chưa là member của workspace nào. Elevated mode cần vai FOUNDER trong một workspace THẬT.');
    warn('Thêm Khoa vào một workspace với role=FOUNDER (data decision — script không tự tạo workspace).');
  } else if (founderMemberships.length === 0) {
    warn(`Khoa có ${memberships.length} membership nhưng KHÔNG có vai FOUNDER — elevated mode sẽ không kích hoạt được.`);
    for (const m of memberships) {
      console.log(`    · ws#${m.workspace.id} slug=${m.workspace.slug} role=${m.role}`);
    }
  } else {
    for (const m of founderMemberships) {
      pass(`FOUNDER @ ws#${m.workspace.id} slug=${m.workspace.slug} name="${m.workspace.name}" isDefault=${m.isDefault}`);
    }
  }

  // 3. Step-up 2FA note (no bootstrap — enrolls on first use)
  head('Step-up 2FA (elevated mode)');
  console.log('  ℹ Step-up TOTP secret (stepUpSecret) tự enroll lần đầu Khoa vào /settings/identity-reveal.');
  console.log('    Không seed sẵn — mỗi FOUNDER tự enroll (D468).');

  // 4. State snapshot: active workspaces + memberships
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
