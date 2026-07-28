import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SAMPLE_CIDS = [
  { cid: '348-992-7562', name: 'Kalclarke Kalclarke', currency: 'VND', status: 'OK',     balance: 12_090_090, threshold: 12_090_090, totalSpend: 9_306_999_522, billingDate: '2026-07-29', payment: 'Visa', last4: '7548', paymentStatus: 'OK' },
  { cid: '706-741-0433', name: 'Mountain View Coffee', currency: 'USD', status: 'PAYMENT_DUE_SOON', balance: 142.50, threshold: 500, totalSpend: 18_240.18, billingDate: '2026-07-03', payment: 'Visa', last4: '4011', paymentStatus: 'OK' },
  { cid: '385-413-2903', name: 'Han River Travel', currency: 'KRW', status: 'PAYMENT_ISSUE', balance: 0, threshold: 50_000, totalSpend: 1_180_000, billingDate: '2026-06-30', payment: 'Mastercard', last4: '9182', paymentStatus: 'PAYMENT_ISSUE' },
  { cid: '679-459-0023', name: 'Reef Apparel AU',   currency: 'AUD', status: 'OK', balance: 480, threshold: 1000, totalSpend: 7_300.95, billingDate: '2026-07-15', payment: 'Visa', last4: '5520', paymentStatus: 'OK' },
  { cid: '957-744-0480', name: 'Sai Gon Saigon EDU', currency: 'VND', status: 'SUSPENDED', balance: 0, threshold: 0, totalSpend: 4_280_000, billingDate: '2026-06-28', payment: 'JCB', last4: '0033', paymentStatus: 'OK' },
];

const SAMPLE_CAMPAIGNS_PER_CID = (cidName, currency) => [
  { name: `${cidName} · Search Brand`, status: 'ENABLED', budget: 50_000, clicks: 320, impressions: 4_180, ctr: 7.66, avgCpc: 0.65, cost: 208 },
  { name: `${cidName} · Display`,      status: 'ENABLED', budget: 30_000, clicks: 110, impressions: 5_240, ctr: 2.10, avgCpc: 0.19, cost: 21 },
  { name: `${cidName} · YouTube`,      status: 'PAUSED',  budget: 20_000, clicks: 0,   impressions: 0,     ctr: 0,    avgCpc: 0,    cost: 0 },
];

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL || 'owner@luckycrm.local';
  const password = process.env.SEED_ADMIN_PASSWORD || 'lucky123';
  const passwordHash = await bcrypt.hash(password, 10);

  const owner = await prisma.employee.upsert({
    where: { email },
    update: {},
    create: { name: 'Owner', email, role: 'OWNER' },
  });
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash, name: 'Owner', role: 'OWNER', employeeId: owner.id },
    create: { email, passwordHash, name: 'Owner', role: 'OWNER', employeeId: owner.id },
  });

  const employees = [];
  for (const n of ['Nguyen Van A', 'Tran Thi B', 'Le Van C']) {
    const e = await prisma.employee.upsert({
      where: { email: n.toLowerCase().replace(/\s+/g, '.') + '@luckycrm.local' },
      update: {},
      create: { name: n, email: n.toLowerCase().replace(/\s+/g, '.') + '@luckycrm.local', role: 'MEDIA_BUYER' },
    });
    employees.push(e);
  }

  const projects = [];
  for (const [code, name] of [['PRJ-A', 'Project A'], ['PRJ-B', 'Project B'], ['PRJ-C', 'Project C']]) {
    const p = await prisma.project.upsert({
      where: { code }, update: {}, create: { code, name, ownerEmployeeId: employees[0].id },
    });
    projects.push(p);
  }

  const login = await prisma.loginEmail.upsert({
    where: { loginEmail: 'demo.googleads@gmail.com' },
    update: {},
    create: { loginEmail: 'demo.googleads@gmail.com', authuserIndex: '0', ownerEmployeeId: employees[0].id, status: 'ACTIVE' },
  });

  for (let i = 0; i < SAMPLE_CIDS.length; i++) {
    const s = SAMPLE_CIDS[i];
    const remainingDays = Math.max(0, Math.ceil((new Date(s.billingDate).getTime() - Date.now()) / 86400000));
    const account = await prisma.googleAdsAccount.upsert({
      where: { cid: s.cid },
      update: {},
      create: {
        cid: s.cid,
        loginEmailId: login.id,
        projectId: projects[i % projects.length].id,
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
        lastSyncAt: new Date(),
      },
    });

    for (const c of SAMPLE_CAMPAIGNS_PER_CID(s.name, s.currency)) {
      await prisma.campaign.upsert({
        where: { accountId_campaignName: { accountId: account.id, campaignName: c.name } },
        update: {
          status: c.status, budgetAmount: c.budget, currency: s.currency,
          clicks: c.clicks, impressions: c.impressions, ctr: c.ctr, avgCpc: c.avgCpc, cost: c.cost, actualCost: c.cost,
          lastUpdatedAt: new Date(),
        },
        create: {
          accountId: account.id, campaignName: c.name, status: c.status,
          budgetAmount: c.budget, currency: s.currency,
          clicks: c.clicks, impressions: c.impressions, ctr: c.ctr, avgCpc: c.avgCpc, cost: c.cost, actualCost: c.cost,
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

  console.log(`Seed done. Login: ${email} / ${password}`);
  console.log(`Extension device token: ${process.env.EXTENSION_DEVICE_TOKEN || 'dev-device-token-change-me'}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
