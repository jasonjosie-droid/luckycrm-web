// P6 Treasury — CampaignTopup entity.
// Source: xlsx CK Team Sheet 5 (Nạp Tiền Camp) — 31 cột ngày × N project.

import { registry } from '../registry';
import type { EntityDescriptor, FieldDescriptor } from '../types';

export const TOPUP_ACCOUNT_TYPES = ['Ngưỡng', 'Invoice', 'PIN', 'PO'] as const;
export const TOPUP_STATUSES = ['PENDING', 'COMPLETED', 'FAILED', 'REFUNDED'] as const;

const fields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'date', label: 'Ngày', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'date' } },
  { key: 'affiliateOfferId', label: 'Project', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'affiliateOfferId' } },
  { key: 'cid', label: 'CID', category: 'identity', render: 'mono', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'cid' },
    hint: 'Optional — nếu topup gán vào 1 Google Ads account.' },
  { key: 'accountType', label: 'Loại TK', category: 'meta', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'accountType' },
    hint: 'Ngưỡng | Invoice | PIN | PO' },
  { key: 'amount', label: 'Số tiền', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'amount' } },
  { key: 'currency', label: 'Tiền tệ', category: 'money', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'currency' } },
  { key: 'amountUsd', label: 'Số tiền (USD)', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'amountUsd' } },
  { key: 'rateUsd', label: 'Rate USD (snapshot)', category: 'money', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'rateUsd' } },
  { key: 'feeAmount', label: 'Phí chuyển', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'feeAmount' } },
  { key: 'status', label: 'Trạng thái', category: 'meta', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'status' },
    hint: 'PENDING | COMPLETED | FAILED | REFUNDED' },
  { key: 'fundContributionId', label: 'Nguồn quỹ', category: 'lineage', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'fundContributionId' },
    hint: 'Trace về FundContribution nguồn — reconciliation từ Fund → Topup.' },
  { key: 'paidBy', label: 'Người TT', category: 'identity', render: 'text', pii: 'personal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'paidBy' } },
  { key: 'note', label: 'Ghi chú', category: 'meta', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'note' } },
];

export class CampaignTopup {
  constructor(private raw: Record<string, unknown>) {}
  get id(): number { return this.raw.id as number; }
  get date(): string { return this.raw.date as string; }
  get affiliateOfferId(): number { return this.raw.affiliateOfferId as number; }
  get amount(): number { return Number(this.raw.amount); }
  get currency(): string { return this.raw.currency as string; }
  get accountType(): string { return this.raw.accountType as string; }
  get status(): string { return this.raw.status as string; }

  amountUsd(): number | null {
    if (this.raw.amountUsd != null) return Number(this.raw.amountUsd);
    if (this.currency === 'USD') return this.amount;
    const rate = this.raw.rateUsd == null ? null : Number(this.raw.rateUsd);
    return rate ? this.amount / rate : null;
  }

  isCompleted(): boolean { return this.status === 'COMPLETED'; }
  isPending(): boolean { return this.status === 'PENDING'; }

  totalWithFee(): number {
    const fee = this.raw.feeAmount == null ? 0 : Number(this.raw.feeAmount);
    return this.amount + fee;
  }

  toJSON() {
    return {
      id: this.id,
      date: this.date,
      affiliateOfferId: this.affiliateOfferId,
      cid: this.raw.cid,
      accountType: this.accountType,
      amount: this.amount,
      currency: this.currency,
      amountUsd: this.amountUsd(),
      rateUsd: this.raw.rateUsd,
      feeAmount: this.raw.feeAmount,
      status: this.status,
      fundContributionId: this.raw.fundContributionId,
      paidBy: this.raw.paidBy,
      note: this.raw.note,
    };
  }
}

export const CampaignTopupEntity: EntityDescriptor = {
  name: 'CampaignTopup',
  boundary: 'lkcrm',
  description: 'Nạp tiền vào 1 project/CID — bridge Fund → Ads spend (Nạp Tiền Camp sheet).',
  version: '1.0.0',
  fields,
  hydrate: (raw) => new CampaignTopup(raw),
  relations: [
    { from: 'affiliateOfferId', to: { entity: 'AffiliateOffer', field: 'id' }, kind: 'refers-to' },
    { from: 'fundContributionId', to: { entity: 'FundContribution', field: 'id' }, kind: 'refers-to' },
    { from: 'cid', to: { entity: 'GoogleAdsAccount', field: 'cid' }, kind: 'refers-to' },
  ],
};

registry.register(CampaignTopupEntity);
