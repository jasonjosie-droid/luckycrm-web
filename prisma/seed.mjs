import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// v2 seed (2026-07-29) — generic mockup, sci-fi/color themes, no real business names.
// Covers Gmail-identity v1 schema (LoginEmail + GpmProfile + Gmail M:M joins).
const SAMPLE_CIDS = [
  { cid: '348-992-7562', name: 'Nova Retail',       currency: 'VND', status: 'OK',               balance: 12_090_090,    threshold: 12_090_090,  totalSpend: 9_306_999_522, billingDate: '2026-07-29', payment: 'Visa',       last4: '7548', paymentStatus: 'OK' },
  { cid: '706-741-0433', name: 'Aster Beverages',   currency: 'USD', status: 'PAYMENT_DUE_SOON', balance: 142.50,        threshold: 500,         totalSpend: 18_240.18,     billingDate: '2026-07-03', payment: 'Visa',       last4: '4011', paymentStatus: 'OK' },
  { cid: '385-413-2903', name: 'Meridian Travel',   currency: 'KRW', status: 'PAYMENT_ISSUE',    balance: 0,             threshold: 50_000,      totalSpend: 1_180_000,     billingDate: '2026-06-30', payment: 'Mastercard', last4: '9182', paymentStatus: 'PAYMENT_ISSUE' },
  { cid: '679-459-0023', name: 'Cobalt Apparel',    currency: 'AUD', status: 'OK',               balance: 480,           threshold: 1000,        totalSpend: 7_300.95,      billingDate: '2026-07-15', payment: 'Visa',       last4: '5520', paymentStatus: 'OK' },
  { cid: '957-744-0480', name: 'Zenith Education',  currency: 'VND', status: 'SUSPENDED',        balance: 0,             threshold: 0,           totalSpend: 4_280_000,     billingDate: '2026-06-28', payment: 'JCB',        last4: '0033', paymentStatus: 'OK' },
  { cid: '512-118-3391', name: 'Orion Media',       currency: 'USD', status: 'OK',               balance: 2_450.00,      threshold: 5_000,       totalSpend: 84_120.50,     billingDate: '2026-07-30', payment: 'Amex',       last4: '1002', paymentStatus: 'OK' },
  { cid: '249-880-1274', name: 'Solstice Wellness', currency: 'EUR', status: 'WARNING',          balance: 89.20,         threshold: 300,         totalSpend: 12_450.75,     billingDate: '2026-07-05', payment: 'Visa',       last4: '3388', paymentStatus: 'OK' },
  { cid: '813-334-5670', name: 'Vertex SaaS',       currency: 'USD', status: 'OK',               balance: 5_100.00,      threshold: 10_000,      totalSpend: 156_780.40,    billingDate: '2026-08-01', payment: 'Mastercard', last4: '7712', paymentStatus: 'OK' },
];

// Landing domains for realistic KPI test (offer auto-match will hit).
const DOMAIN_BY_CID = {
  '348-992-7562': ['novaretail.co', 'novaretail.vn'],
  '706-741-0433': ['asterbeverages.com'],
  '385-413-2903': ['meridian-travel.kr'],
  '679-459-0023': ['cobaltapparel.au'],
  '957-744-0480': ['zenith-edu.vn'],
  '512-118-3391': ['orionmedia.io'],
  '249-880-1274': ['solstice-wellness.eu'],
  '813-334-5670': ['vertex-saas.app'],
};

const SAMPLE_CAMPAIGNS_PER_CID = (cidName, currency, domains) => [
  { name: `${cidName} · Search Brand`,   status: 'ENABLED', budget: 50_000, clicks: 320, impressions: 4_180, ctr: 7.66, avgCpc: 0.65, cost: 208, finalUrls: [`https://${domains[0]}/`] },
  { name: `${cidName} · Search Generic`, status: 'ENABLED', budget: 40_000, clicks: 512, impressions: 9_824, ctr: 5.21, avgCpc: 0.41, cost: 210, finalUrls: [`https://${domains[0]}/promo`] },
  { name: `${cidName} · Display`,        status: 'ENABLED', budget: 30_000, clicks: 110, impressions: 5_240, ctr: 2.10, avgCpc: 0.19, cost: 21, finalUrls: [`https://${domains[0]}/`] },
  { name: `${cidName} · YouTube`,        status: 'PAUSED',  budget: 20_000, clicks: 0,   impressions: 0,     ctr: 0,    avgCpc: 0,    cost: 0,   finalUrls: [`https://${domains[0]}/`] },
];

async function main() {
  // Giá trị chuẩn duy nhất — phải khớp docker-compose.yml + .env.example.
  // Lệch email giữa các tài liệu là đẻ tài khoản quản trị thừa (sự cố 29/07 · KT K1d).
  const email = process.env.SEED_ADMIN_EMAIL || 'owner@luckycrm.local';
  const workspaceSlug = process.env.SEED_WORKSPACE_SLUG || 'default';
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) {
    throw new Error('SEED_ADMIN_PASSWORD phải được đặt trước khi seed — không có mặc định. Chạy lại: SEED_ADMIN_PASSWORD=<mật khẩu> npx prisma db seed');
  }
  const passwordHash = await bcrypt.hash(password, 10);

  // Workspace first — Employee.workspaceId is NOT NULL (P2.C 2026-08-03).
  const workspace = await prisma.workspace.upsert({
    where: { slug: workspaceSlug },
    update: {},
    create: { slug: workspaceSlug, name: 'Default Workspace' },
  });
  const workspaceId = workspace.id;

  // User before Employee so Employee.userId (reverse-N per go-live-3f X1c 2026-08-03) can point at it.
  // role='FOUNDER' matches K11 D95 3-tier ladder (STAFF < LEADER < FOUNDER) and the Membership role below.
  // emailVerified=true bypasses login POST 401 at src/app/api/auth/login/route.ts:50 so /dashboard is reachable.
  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, name: 'Owner', role: 'FOUNDER', emailVerified: true },
    create: { email, passwordHash, name: 'Owner', role: 'FOUNDER', emailVerified: true },
  });

  // Employee Owner uses composite unique per M1 2026-08-03; link back to User via userId.
  const owner = await prisma.employee.upsert({
    where: { Employee_workspaceId_email_key: { workspaceId, email } },
    update: { userId: user.id },
    create: { workspaceId, name: 'Owner', email, role: 'OWNER', userId: user.id },
  });

  // Membership: link Owner User to Default Workspace as FOUNDER + isDefault=true.
  // Without this, resolveActiveWorkspace(session) throws "limbo" (memberships=0) and
  // /dashboard is unreachable — blocks Playwright e2e-render fixtures.ts:12 waitForURL(/\/dashboard/).
  await prisma.membership.upsert({
    where: { userId_workspaceId: { userId: user.id, workspaceId } },
    update: { role: 'FOUNDER' },
    create: { userId: user.id, workspaceId, role: 'FOUNDER', isDefault: true },
  });

  const employees = [];
  for (const n of ['Alex Reyes', 'Priya Sharma', 'Jordan Kim', 'Maya Chen']) {
    const empEmail = n.toLowerCase().replace(/\s+/g, '.') + '@luckycrm.local';
    const emp = await prisma.employee.upsert({
      where: { Employee_workspaceId_email_key: { workspaceId, email: empEmail } },
      update: {},
      create: { workspaceId, name: n, email: empEmail, role: 'MEDIA_BUYER' },
    });
    employees.push(emp);
  }

  // Project model was dropped IA/N0 2026-08-12 — the 3-project loop that lived here is gone.

  // v1 Gmail identity: 3 gmails owned by different employees (M:M testing).
  const gmails = [];
  for (const [addr, empIdx] of [
    ['runner.aurora@gmail.com', 0],
    ['pilot.stellar@gmail.com', 1],
    ['ops.beacon@gmail.com',    2],
  ]) {
    const g = await prisma.loginEmail.upsert({
      where: { loginEmail: addr },
      update: {},
      create: { loginEmail: addr, authuserIndex: '0', ownerEmployeeId: employees[empIdx].id, status: 'ACTIVE' },
    });
    gmails.push(g);
  }

  // 4 mock GPM profiles — different employees, some overlap gmails.
  const profiles = [];
  const profileNames = ['aurora-01', 'stellar-02', 'beacon-03', 'polaris-04'];
  for (let i = 0; i < profileNames.length; i++) {
    const p = await prisma.gpmProfile.upsert({
      where: { profileName: profileNames[i] },
      update: {},
      create: {
        profileName: profileNames[i],
        gpmProfileId: `gpm-${1000 + i}`,
        gpmVersion: i % 2 === 0 ? 'OLD' : 'GLOBAL',
        ownerEmployeeId: employees[i % employees.length].id,
        status: 'ACTIVE',
        lastSeenAt: new Date(),
      },
    });
    profiles.push(p);
  }

  // Gmail ↔ Profile M:M — some gmails on multiple profiles, some profiles have multiple gmails.
  const profileGmailLinks = [
    [0, 0, true],  // aurora-01 uses runner.aurora (primary)
    [1, 0, false], // aurora-01 also has stellar
    [1, 1, true],  // stellar-02 uses pilot.stellar (primary)
    [2, 2, true],  // beacon-03 uses ops.beacon (primary)
    [3, 0, true],  // polaris-04 uses runner.aurora (same gmail as aurora-01!)
  ];
  for (const [pi, gi, primary] of profileGmailLinks) {
    await prisma.gpmProfileGmailLink.upsert({
      where: { gpmProfileId_loginEmailId: { gpmProfileId: profiles[pi].id, loginEmailId: gmails[gi].id } },
      update: {},
      create: {
        gpmProfileId: profiles[pi].id,
        loginEmailId: gmails[gi].id,
        authuserIndex: '0',
        isPrimary: primary,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
        timesSeen: 5,
      },
    });
  }

  for (let i = 0; i < SAMPLE_CIDS.length; i++) {
    const s = SAMPLE_CIDS[i];
    const remainingDays = Math.max(0, Math.ceil((new Date(s.billingDate).getTime() - Date.now()) / 86400000));
    const primaryGmailIdx = i % gmails.length;
    const primaryProfileIdx = i % profiles.length;
    const domains = DOMAIN_BY_CID[s.cid] || ['example.com'];

    const account = await prisma.googleAdsAccount.upsert({
      where: { cid: s.cid },
      // Update accountName + currency on re-seed so legacy names (Kalclarke) get replaced.
      // Do NOT overwrite fields ext could sync (balance, spend, businessName, etc.) —
      // only the identity-shaped mockup fields.
      update: {
        accountName: s.name,
        currency: s.currency,
        computedStatus: s.status,
      },
      create: {
        // GoogleAdsAccount.workspaceId is NOT NULL (P2 2026-08-02); FK to Workspace, no @default.
        workspaceId,
        cid: s.cid,
        loginEmailId: gmails[primaryGmailIdx].id,
        primaryGpmProfileId: profiles[primaryProfileIdx].id,
        assignedEmployeeId: employees[i % employees.length].id,
        accountName: s.name,
        currency: s.currency,
        timezone: 'Asia/Ho_Chi_Minh',
        status: s.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
        permissionLevel: 'ADMIN',
        accountType: 'Business',
        limitText: 'NO LIMIT',
        hiddenLimitAmount: s.threshold * 2,
        currentThresholdAmount: s.threshold,
        balanceAmount: s.balance,
        totalSpendAmount: s.totalSpend,
        billingDate: s.billingDate,
        billingRemainingDays: remainingDays,
        paymentMethodType: s.payment,
        paymentMethodLast4: s.last4,
        paymentStatus: s.paymentStatus,
        computedStatus: s.status,
        // v2 fields:
        businessName: `${s.name} Ltd.`,
        addressLines: JSON.stringify([`${100 + i} ${s.name} Way`, `Suite ${i + 1}`, `${s.currency === 'USD' ? 'New York, NY 10001' : s.currency === 'EUR' ? 'Berlin, DE' : s.currency === 'AUD' ? 'Sydney, NSW' : 'Ho Chi Minh City'}`]),
        uniqueDomains: JSON.stringify(domains),
        finalUrls: JSON.stringify(domains.map((d) => `https://${d}/`)),
        currentMonthNetCost: s.totalSpend * 0.08,
        adsRunningStatus: s.status === 'SUSPENDED' ? 'STOPPED' : 'RUNNING',
        campaignsClicks: 942,
        campaignsImpressions: 19_244,
        campaignsCtr: 4.89,
        campaignsAvgCpc: 0.42,
        campaignsCost: 439,
        lastSyncAt: new Date(),
        lastSeenAt: new Date(),
      },
    });

    // GmailAccountAccess: primary gmail always, plus 1 secondary for testing M:M.
    await prisma.gmailAccountAccess.upsert({
      where: { loginEmailId_googleAdsAccountId: { loginEmailId: gmails[primaryGmailIdx].id, googleAdsAccountId: account.id } },
      update: {},
      create: {
        loginEmailId: gmails[primaryGmailIdx].id,
        googleAdsAccountId: account.id,
        authuserIndex: '0',
        permissionLevel: 'ADMIN',
        role: 'PRIMARY',
        isPrimary: true,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
        timesSeen: 12,
      },
    });
    // Secondary: every 2nd CID gets an extra gmail with STANDARD role.
    if (i % 2 === 1) {
      const secondaryIdx = (primaryGmailIdx + 1) % gmails.length;
      await prisma.gmailAccountAccess.upsert({
        where: { loginEmailId_googleAdsAccountId: { loginEmailId: gmails[secondaryIdx].id, googleAdsAccountId: account.id } },
        update: {},
        create: {
          loginEmailId: gmails[secondaryIdx].id,
          googleAdsAccountId: account.id,
          authuserIndex: '1',
          permissionLevel: 'STANDARD',
          role: 'STANDARD',
          isPrimary: false,
          firstSeenAt: new Date(),
          lastSeenAt: new Date(),
          timesSeen: 3,
        },
      });
    }

    // GpmProfileAccountLink
    await prisma.gpmProfileAccountLink.upsert({
      where: { gpmProfileId_googleAdsAccountId: { gpmProfileId: profiles[primaryProfileIdx].id, googleAdsAccountId: account.id } },
      update: {},
      create: {
        gpmProfileId: profiles[primaryProfileIdx].id,
        googleAdsAccountId: account.id,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
        timesSeen: 8,
        confidence: 'HIGH',
      },
    });

    for (const c of SAMPLE_CAMPAIGNS_PER_CID(s.name, s.currency, domains)) {
      await prisma.campaign.upsert({
        where: { accountId_campaignName: { accountId: account.id, campaignName: c.name } },
        update: {
          status: c.status, budgetAmount: c.budget, currency: s.currency,
          clicks: c.clicks, impressions: c.impressions, ctr: c.ctr, avgCpc: c.avgCpc, cost: c.cost, actualCost: c.cost,
          finalUrls: JSON.stringify(c.finalUrls),
          primaryDomain: domains[0],
          lastUpdatedAt: new Date(),
        },
        create: {
          accountId: account.id, campaignName: c.name, status: c.status,
          budgetAmount: c.budget, currency: s.currency,
          clicks: c.clicks, impressions: c.impressions, ctr: c.ctr, avgCpc: c.avgCpc, cost: c.cost, actualCost: c.cost,
          finalUrls: JSON.stringify(c.finalUrls),
          primaryDomain: domains[0],
          lastUpdatedAt: new Date(),
        },
      });
    }

    if (s.status === 'PAYMENT_DUE_SOON') {
      await prisma.alert.create({ data: { type: 'PAYMENT_DUE_SOON', severity: 'HIGH', title: `Sắp tới ngày thanh toán ${s.cid}`, message: `Còn ${remainingDays} ngày`, relatedCid: s.cid } });
    }
    if (s.status === 'PAYMENT_ISSUE') {
      await prisma.alert.create({ data: { type: 'PAYMENT_ISSUE', severity: 'CRITICAL', title: `Thanh toán lỗi ${s.cid}`, message: 'Card declined / expired', relatedCid: s.cid } });
    }
    if (s.status === 'SUSPENDED') {
      await prisma.alert.create({ data: { type: 'ACCOUNT_SUSPENDED', severity: 'CRITICAL', title: `Tài khoản bị khoá ${s.cid}`, relatedCid: s.cid } });
    }
  }

  console.log(`Seed v2 done. Login: ${email} (dùng SEED_ADMIN_PASSWORD của bạn)`);
  console.log(`Workspace: ${workspace.slug} · Employees: ${employees.length} · Gmails: ${gmails.length} · Profiles: ${profiles.length} · CIDs: ${SAMPLE_CIDS.length}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
