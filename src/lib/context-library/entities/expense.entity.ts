// P6 Treasury — Expense entity.
// Source: xlsx CK Team Sheet 2 (Thu-Chi MMO) — daily expense log.

import { registry } from '../registry';
import type { EntityDescriptor, FieldDescriptor } from '../types';

export const EXPENSE_CATEGORIES = [
  'Nguyên liệu',    // supplies (accounts, PayPal, gmail — legacy grouped)
  'Chi phí Ads',    // ads spend passthrough
  'Chi phí khác',   // other ops
  'Commission',     // commission paid to affiliates
  'Salary',         // team payroll (legacy — see "Lương")
  'Rent',           // office rent
  'Software',       // tools subscription (legacy — see "AI subs")
  'Rút quỹ',        // fund withdrawal (Sheet 1 "Theo dõi rút tiền")
  'Other',
  // Dashboard v1 Phase A additions (Jason 2026-08-04 · 12+ category list for W13 chip breakdown)
  'Gmail',          // gmail account purchase
  'Proxy',          // proxy service subs
  'Lương',          // Vietnamese-native alt for Salary
  'TUT',            // tutorials / training
  'AI subs',        // AI/LLM subs (Claude/OpenAI/Gemini)
  'API',            // API cost passthrough
  'Điện nước',      // utility (electricity/water)
  'Community',      // community/private group access
  'Invoice-topup',  // invoice-based topups
  'KYC-docs',       // KYC document purchase
  'Uncategorized',  // catch-all (see also "Other" legacy)
] as const;

const fields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'date', label: 'Ngày chi', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'date' } },
  { key: 'category', label: 'Danh mục', category: 'meta', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'category' },
    hint: 'Nguyên liệu | Chi phí Ads | Chi phí khác | Commission | Salary | Rent | Software | Rút quỹ | Other | Gmail | Proxy | Lương | TUT | AI subs | API | Điện nước | Community | Invoice-topup | KYC-docs | Uncategorized' },
  { key: 'description', label: 'Diễn giải', category: 'meta', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'description' } },
  { key: 'amount', label: 'Số tiền', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'amount' } },
  { key: 'currency', label: 'Tiền tệ', category: 'money', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'currency' } },
  { key: 'amountUsd', label: 'Số tiền (USD)', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'amountUsd' },
    hint: 'Derived at write-time via rateUsd. Recompute on rate change (defer job).' },
  { key: 'rateUsd', label: 'Rate USD (snapshot)', category: 'money', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'rateUsd' } },
  { key: 'paidBy', label: 'Người TT', category: 'identity', render: 'text', pii: 'personal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'paidBy' } },
  { key: 'affiliateOfferId', label: 'Project', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'affiliateOfferId' },
    hint: 'Optional link nếu chi phí thuộc 1 project cụ thể.' },
  { key: 'note', label: 'Ghi chú', category: 'meta', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'note' } },
];

export class Expense {
  constructor(private raw: Record<string, unknown>) {}
  get id(): number { return this.raw.id as number; }
  get date(): string { return this.raw.date as string; }
  get amount(): number { return Number(this.raw.amount); }
  get currency(): string { return this.raw.currency as string; }
  get category(): string { return this.raw.category as string; }

  amountUsd(): number | null {
    if (this.raw.amountUsd != null) return Number(this.raw.amountUsd);
    if (this.currency === 'USD') return this.amount;
    const rate = this.raw.rateUsd == null ? null : Number(this.raw.rateUsd);
    return rate ? this.amount / rate : null;
  }

  isAdsSpend(): boolean {
    return this.category === 'Chi phí Ads';
  }

  toJSON() {
    return {
      id: this.id,
      date: this.date,
      category: this.category,
      description: this.raw.description,
      amount: this.amount,
      currency: this.currency,
      amountUsd: this.amountUsd(),
      rateUsd: this.raw.rateUsd,
      paidBy: this.raw.paidBy,
      affiliateOfferId: this.raw.affiliateOfferId,
      note: this.raw.note,
    };
  }
}

export const ExpenseEntity: EntityDescriptor = {
  name: 'Expense',
  boundary: 'lkcrm',
  description: 'Cash outflow: daily expense log (Thu-Chi MMO sheet).',
  version: '1.0.0',
  fields,
  hydrate: (raw) => new Expense(raw),
  relations: [
    { from: 'affiliateOfferId', to: { entity: 'AffiliateOffer', field: 'id' }, kind: 'refers-to' },
  ],
};

registry.register(ExpenseEntity);
