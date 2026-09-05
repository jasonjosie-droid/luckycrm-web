// P6 Treasury — Repository layer.
// Wraps Prisma access. Consumers use hydrate() to get OOP domain instances from Context Library.

import { prisma } from '@/lib/db';
import { Encryptor } from '@/lib/context-library/encryptor';
import type {
  FundContributionInput,
  ProfitSplitInput,
  ExpenseInput,
  CampaignTopupInput,
  PrepaidCardInput,
  CardAssignmentInput,
} from './types';

// ─── FundContribution ─────────────────────────────────────────────────
// K4 · FUND v2 (D114): filter theo contributorUserId (soft FK) — NULL cho phép.
export const fundRepo = {
  async list(opts: { workspaceId?: number | null; dateFrom?: string; dateTo?: string; contributorUserId?: number } = {}) {
    return prisma.fundContribution.findMany({
      where: {
        ...(opts.workspaceId !== undefined ? { workspaceId: opts.workspaceId } : {}),
        ...(opts.dateFrom || opts.dateTo ? {
          date: { ...(opts.dateFrom ? { gte: opts.dateFrom } : {}), ...(opts.dateTo ? { lte: opts.dateTo } : {}) },
        } : {}),
        ...(opts.contributorUserId != null ? { contributorUserId: opts.contributorUserId } : {}),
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
        contributorUserId: input.contributorUserId,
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

// ─── ProfitSplit (M10 · K4 · D38 · D72 · D114f) ────────────────────────
// Chia lãi THÁNG × NGƯỜI. amount = VNĐ (không currencyId · Jason chốt 17/08).
// toCapital tick từng lần: true ⇒ suy vào Quỹ Giữ; false ⇒ chia về túi.
// Quyền tạo/sửa gác ở API route (FOUNDER+ · cùng bậc D40 · D85).
export const profitSplitRepo = {
  async list(opts: { workspaceId: number; month?: string; contributorUserId?: number } ) {
    return prisma.profitSplit.findMany({
      where: {
        workspaceId: opts.workspaceId,
        ...(opts.month ? { month: opts.month } : {}),
        ...(opts.contributorUserId != null ? { contributorUserId: opts.contributorUserId } : {}),
      },
      orderBy: [{ month: 'desc' }, { createdAt: 'desc' }],
    });
  },
  async create(input: ProfitSplitInput) {
    return prisma.profitSplit.create({
      data: {
        workspaceId: input.workspaceId,
        month: input.month,
        contributorUserId: input.contributorUserId,
        amount: input.amount,
        toCapital: input.toCapital,
        note: input.note ?? null,
        createdById: input.createdById ?? null,
      },
    });
  },
  async update(id: number, patch: Partial<Pick<ProfitSplitInput, 'amount' | 'toCapital' | 'month' | 'note'>>) {
    return prisma.profitSplit.update({
      where: { id },
      data: {
        ...(patch.amount != null ? { amount: patch.amount } : {}),
        ...(patch.toCapital != null ? { toCapital: patch.toCapital } : {}),
        ...(patch.month != null ? { month: patch.month } : {}),
        ...(patch.note !== undefined ? { note: patch.note } : {}),
      },
    });
  },
  async remove(id: number) {
    return prisma.profitSplit.delete({ where: { id } });
  },
  async findById(id: number) {
    return prisma.profitSplit.findUnique({ where: { id } });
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
        paidByUserId: input.paidByUserId ?? null,
        isPersonalAdvance: input.isPersonalAdvance ?? false,
        // K5a · D30b · D117(c) · cờ VUÔNG GÓC — đi độc lập với isPersonalAdvance.
        excludeFromFund: input.excludeFromFund ?? false,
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
        affiliateOfferId: input.affiliateOfferId ?? null,     // D354 vế iii · Dự án tùy chọn
        destinationAccountId: input.destinationAccountId ?? null, // D354 vế ii · nơi giữ tiền FK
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
  // K-TOPUP-CRUD-α+ β (2026-09-05 · D354): PATCH+DELETE khuôn từ expense/[id].
  async findById(id: number) {
    return prisma.campaignTopup.findUnique({
      where: { id },
      include: {
        affiliateOffer: { select: { offerName: true, landingDomain: true } },
        destinationAccount: { select: { id: true, kind: true, name: true, active: true } },
      },
    });
  },
  async update(id: number, input: Partial<CampaignTopupInput>) {
    // Nếu client đưa currency code (không kèm currencyId), resolve từ Currency table (D89).
    let currencyId = input.currencyId;
    if (currencyId === undefined && input.currency) {
      const cur = await prisma.currency.findUnique({ where: { code: input.currency } });
      if (cur) currencyId = cur.id;
    }
    return prisma.campaignTopup.update({
      where: { id },
      data: {
        ...(input.date !== undefined ? { date: input.date } : {}),
        ...(input.affiliateOfferId !== undefined ? { affiliateOfferId: input.affiliateOfferId } : {}),
        ...(input.destinationAccountId !== undefined ? { destinationAccountId: input.destinationAccountId } : {}),
        ...(input.cid !== undefined ? { cid: input.cid } : {}),
        ...(input.accountType !== undefined ? { accountType: input.accountType } : {}),
        ...(input.amount !== undefined ? { amount: input.amount } : {}),
        ...(input.amountSource !== undefined ? { amountSource: input.amountSource } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(currencyId !== undefined ? { currencyId } : {}),
        ...(input.rateVndPerUnit !== undefined ? { rateVndPerUnit: input.rateVndPerUnit } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.fundContributionId !== undefined ? { fundContributionId: input.fundContributionId } : {}),
        ...(input.paidBy !== undefined ? { paidBy: input.paidBy } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
    });
  },
  async delete(id: number) {
    return prisma.campaignTopup.delete({ where: { id } });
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
