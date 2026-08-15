// P6 Treasury — Repository layer.
// Wraps Prisma access. Consumers use hydrate() to get OOP domain instances from Context Library.

import { prisma } from '@/lib/db';
import { Encryptor } from '@/lib/context-library/encryptor';
import type {
  FundContributionInput,
  ExpenseInput,
  CampaignTopupInput,
  PrepaidCardInput,
  CardAssignmentInput,
} from './types';

// ─── FundContribution ─────────────────────────────────────────────────
export const fundRepo = {
  async list(opts: { workspaceId?: number | null; dateFrom?: string; dateTo?: string; contributor?: string } = {}) {
    return prisma.fundContribution.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(opts.dateFrom || opts.dateTo ? {
          date: { ...(opts.dateFrom ? { gte: opts.dateFrom } : {}), ...(opts.dateTo ? { lte: opts.dateTo } : {}) },
        } : {}),
        ...(opts.contributor ? { contributor: opts.contributor } : {}),
      },
      orderBy: { date: 'desc' },
    });
  },
  async create(input: FundContributionInput) {
    return prisma.fundContribution.create({
      data: {
        workspaceId: input.workspaceId ?? null,
        date: input.date,
        amount: input.amount,
        currency: input.currency ?? 'VND',
        contributor: input.contributor,
        rateUsd: input.rateUsd ?? null,
        note: input.note ?? null,
        createdById: input.createdById ?? null,
      },
    });
  },
  async findById(id: number) {
    return prisma.fundContribution.findUnique({ where: { id } });
  },
};

// ─── Expense ──────────────────────────────────────────────────────────
export const expenseRepo = {
  async list(opts: { workspaceId?: number | null; dateFrom?: string; dateTo?: string; category?: string; affiliateOfferId?: number } = {}) {
    return prisma.expense.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(opts.dateFrom || opts.dateTo ? {
          date: { ...(opts.dateFrom ? { gte: opts.dateFrom } : {}), ...(opts.dateTo ? { lte: opts.dateTo } : {}) },
        } : {}),
        ...(opts.category ? { category: opts.category } : {}),
        ...(opts.affiliateOfferId ? { affiliateOfferId: opts.affiliateOfferId } : {}),
      },
      orderBy: { date: 'desc' },
    });
  },
  async create(input: ExpenseInput) {
    const amountUsd = input.amountUsd ?? (input.currency === 'USD' ? input.amount : (input.rateUsd ? input.amount / input.rateUsd : null));
    return prisma.expense.create({
      data: {
        workspaceId: input.workspaceId ?? null,
        date: input.date,
        category: input.category,
        description: input.description,
        amount: input.amount,
        currency: input.currency ?? 'VND',
        amountUsd,
        rateUsd: input.rateUsd ?? null,
        paidBy: input.paidBy,
        affiliateOfferId: input.affiliateOfferId ?? null,
        note: input.note ?? null,
        createdById: input.createdById ?? null,
      },
    });
  },
};

// ─── CampaignTopup ────────────────────────────────────────────────────
export const topupRepo = {
  async list(opts: { workspaceId?: number | null; dateFrom?: string; dateTo?: string; affiliateOfferId?: number; cid?: string; status?: string } = {}) {
    return prisma.campaignTopup.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(opts.dateFrom || opts.dateTo ? {
          date: { ...(opts.dateFrom ? { gte: opts.dateFrom } : {}), ...(opts.dateTo ? { lte: opts.dateTo } : {}) },
        } : {}),
        ...(opts.affiliateOfferId ? { affiliateOfferId: opts.affiliateOfferId } : {}),
        ...(opts.cid ? { cid: opts.cid } : {}),
        ...(opts.status ? { status: opts.status } : {}),
      },
      include: { affiliateOffer: { select: { offerName: true, landingDomain: true } } },
      orderBy: { date: 'desc' },
    });
  },
  // K3a-v2: 4 input, 2 vế suy ra không lưu (phí = source − dest, TT VNĐ = rate × source).
  // currencyId resolve from currency code nếu không đưa trực tiếp — bảng Currency là SoT (D89).
  async create(input: CampaignTopupInput) {
    const accountType: string = input.accountType ?? 'Ngưỡng';   // Taxonomy-driven · D90
    let currencyId = input.currencyId ?? null;
    const currencyCode = input.currency ?? 'VND';
    if (currencyId == null) {
      const cur = await prisma.currency.findUnique({ where: { code: currencyCode } });
      currencyId = cur?.id ?? null;
    }
    return prisma.campaignTopup.create({
      data: {
        workspaceId: input.workspaceId ?? null,
        date: input.date,
        affiliateOfferId: input.affiliateOfferId,
        cid: input.cid ?? null,
        accountType,
        amount: input.amount,                                 // lượng ĐÍCH (Quỹ Ads)
        amountSource: input.amountSource ?? null,             // lượng NGUỒN (Tiền Chuyển)
        currency: currencyCode,                               // denorm display code
        currencyId,                                           // FK SoT (D89)
        rateVndPerUnit: input.rateVndPerUnit ?? null,         // ₫ / 1 đơn vị (nhập tay)
        status: input.status ?? 'PENDING',
        fundContributionId: input.fundContributionId ?? null,
        paidBy: input.paidBy ?? null,
        note: input.note ?? null,
        createdById: input.createdById ?? null,
      },
    });
  },
  async updateStatus(id: number, status: string) {
    return prisma.campaignTopup.update({ where: { id }, data: { status } });
  },
};

// ─── PrepaidCard ──────────────────────────────────────────────────────
// Sensitive: numberPlain/cvcPlain encrypted at write via Context Library Encryptor.
// Read path in repo returns raw row (with keyEnc/cvcEnc still encrypted); UI/consumer must
// hydrate via PrepaidCard entity + call .fullNumber()/.cvc() only in secure context.
export const cardRepo = {
  async list(opts: { workspaceId?: number | null; status?: string } = {}) {
    return prisma.prepaidCard.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(opts.status ? { status: opts.status } : { revokedAt: null }),
      },
      orderBy: { createdAt: 'desc' },
    });
  },
  async findById(id: number) {
    return prisma.prepaidCard.findUnique({ where: { id }, include: { assignments: { where: { revokedAt: null } } } });
  },
  async create(input: PrepaidCardInput) {
    const numberEnc = input.numberPlain ? Encryptor.encrypt('aes-256-gcm', input.numberPlain) : null;
    const cvcEnc = input.cvcPlain ? Encryptor.encrypt('aes-256-gcm', input.cvcPlain) : null;
    // Auto-derive bin + last4 if numberPlain provided but bin/last4 not set.
    const bin = input.bin ?? (input.numberPlain ? input.numberPlain.replace(/\s+/g, '').slice(0, 6) : null);
    const last4 = input.last4 ?? (input.numberPlain ? input.numberPlain.replace(/\s+/g, '').slice(-4) : null);
    return prisma.prepaidCard.create({
      data: {
        workspaceId: input.workspaceId ?? null,
        label: input.label,
        bin, last4, numberEnc, cvcEnc,
        expiry: input.expiry ?? null,
        brand: input.brand ?? null,
        status: input.status ?? 'ACTIVE',
        note: input.note ?? null,
        createdById: input.createdById ?? null,
      },
    });
  },
  async revoke(id: number) {
    return prisma.prepaidCard.update({ where: { id }, data: { revokedAt: new Date(), status: 'BLOCKED' } });
  },
};

// ─── CardAssignment ───────────────────────────────────────────────────
// audit-wave-1 F-13: workspaceId scope via card.workspaceId (CardAssignment
// không có workspaceId column trực tiếp — scope qua PrepaidCard).
export const assignmentRepo = {
  async listActive(opts: { cardId?: number; employeeId?: number; workspaceId?: number } = {}) {
    return prisma.cardAssignment.findMany({
      where: {
        revokedAt: null,
        ...(opts.cardId ? { cardId: opts.cardId } : {}),
        ...(opts.employeeId ? { employeeId: opts.employeeId } : {}),
        ...(opts.workspaceId !== undefined ? { card: { workspaceId: opts.workspaceId } } : {}),
      },
      include: {
        card: { select: { id: true, label: true, brand: true, last4: true, status: true } },
        employee: { select: { id: true, name: true, email: true } },
      },
      orderBy: { assignedAt: 'desc' },
    });
  },
  async create(input: CardAssignmentInput) {
    return prisma.cardAssignment.create({
      data: { cardId: input.cardId, employeeId: input.employeeId, note: input.note ?? null },
    });
  },
  async revoke(id: number) {
    return prisma.cardAssignment.update({ where: { id }, data: { revokedAt: new Date() } });
  },
};
