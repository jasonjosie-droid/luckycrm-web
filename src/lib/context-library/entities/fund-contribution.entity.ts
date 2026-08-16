// P6 Treasury — FundContribution entity.
// Source: xlsx CK Team Sheet 1 (Tổng Quỹ) — Stt/Ngày Góp/Số Tiền/Người Góp/Ghi chú.
// K4 · FUND v2 (D114): "Người góp" chuyển từ text tự do sang soft FK vào User.

import { registry } from '../registry';
import type { EntityDescriptor, FieldDescriptor } from '../types';

const fields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'workspaceId', label: 'Workspace', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'workspaceId' } },
  { key: 'date', label: 'Ngày góp', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'date' },
    hint: 'YYYY-MM-DD (VN calendar day, TZ-independent)' },
  { key: 'amount', label: 'Số tiền', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'amount' } },
  { key: 'currency', label: 'Tiền tệ', category: 'money', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'currency' } },
  { key: 'contributorUserId', label: 'Người góp (User)', category: 'identity', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'contributorUserId' },
    hint: 'Soft FK vào User (không cascade khi xoá — giữ lịch sử tiền, D114)' },
  { key: 'rateUsd', label: 'Rate USD (snapshot)', category: 'money', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'rateUsd' } },
  { key: 'note', label: 'Ghi chú', category: 'meta', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'note' } },
];

export class FundContribution {
  constructor(private raw: Record<string, unknown>) {}
  get id(): number { return this.raw.id as number; }
  get date(): string { return this.raw.date as string; }
  get amount(): number { return Number(this.raw.amount); }
  get currency(): string { return this.raw.currency as string; }
  get contributorUserId(): number | null { return this.raw.contributorUserId == null ? null : Number(this.raw.contributorUserId); }
  get note(): string | null { return (this.raw.note as string) || null; }

  amountUsd(): number | null {
    const rate = this.raw.rateUsd == null ? null : Number(this.raw.rateUsd);
    if (this.currency === 'USD') return this.amount;
    if (rate == null || rate === 0) return null;
    return this.amount / rate;
  }

  toJSON() {
    return {
      id: this.id,
      date: this.date,
      amount: this.amount,
      currency: this.currency,
      contributorUserId: this.contributorUserId,
      rateUsd: this.raw.rateUsd,
      note: this.note,
      amountUsdDerived: this.amountUsd(),
    };
  }
}

export const FundContributionEntity: EntityDescriptor = {
  name: 'FundContribution',
  boundary: 'lkcrm',
  description: 'Cash inflow: nguồn quỹ đóng góp từ thành viên team (Tổng Quỹ sheet).',
  version: '1.0.0',
  fields,
  hydrate: (raw) => new FundContribution(raw),
};

registry.register(FundContributionEntity);
