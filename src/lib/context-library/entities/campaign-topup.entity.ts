// P6 Treasury — CampaignTopup entity.
// Source: xlsx CK Team Sheet 5 (Nạp Tiền Camp) — 31 cột ngày × N project.

import { registry } from '../registry';
import type { EntityDescriptor, FieldDescriptor } from '../types';

// K3a-v2 · V-FIX-1 · D90: Loại TK là DANH SÁCH MỞ — nguồn duy nhất là bảng `Taxonomy`
// với `kind='ACCOUNT_TYPE'`. CẤM hằng danh sách ở đây; API topup validate qua truy vấn Taxonomy.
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
    hint: 'Invoice | Ngưỡng (D88)' },
  { key: 'amount', label: 'Quỹ Ads', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'amount' },
    hint: 'Lượng ĐÍCH — số đơn vị landed vào Ads account (SHEET §1 C)' },
  { key: 'amountSource', label: 'Tiền Chuyển', category: 'money', render: 'money', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'amountSource' },
    hint: 'Lượng NGUỒN — số đơn vị charged/sent (SHEET §1 D). Phí = source − đích.' },
  { key: 'currency', label: 'Đơn vị (code)', category: 'money', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'currency' } },
  { key: 'currencyId', label: 'Currency (FK)', category: 'lineage', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'currencyId' },
    hint: 'FK Currency — SoT đơn vị (D89 dùng chung toàn hệ).' },
  { key: 'rateVndPerUnit', label: 'Rate (₫/đơn vị)', category: 'money', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'rateVndPerUnit' },
    hint: 'GIÁ MUA — ₫ per 1 đơn vị (nhập tay từng đợt, SHEET §1 F)' },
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
  get amount(): number { return Number(this.raw.amount); }         // lượng ĐÍCH (Quỹ Ads)
  get currency(): string { return this.raw.currency as string; }
  get accountType(): string { return this.raw.accountType as string; }
  get status(): string { return this.raw.status as string; }

  // K3a-v2 · lượng NGUỒN (Tiền Chuyển sent — includes phí)
  amountSource(): number | null {
    return this.raw.amountSource == null ? null : Number(this.raw.amountSource);
  }

  // K3a-v2 · ₫ per 1 đơn vị (nhập tay từng đợt)
  rateVndPerUnit(): number | null {
    return this.raw.rateVndPerUnit == null ? null : Number(this.raw.rateVndPerUnit);
  }

  // Suy ra: phí = source − đích (in native currency)
  fee(): number | null {
    const src = this.amountSource();
    if (src == null) return null;
    return src - this.amount;
  }

  // Suy ra: TT VNĐ = rateVndPerUnit × source (SHEET §1 G = F×D — fix bug A)
  transferVnd(): number | null {
    const src = this.amountSource();
    const rate = this.rateVndPerUnit();
    if (src == null || rate == null) return null;
    return rate * src;
  }

  isCompleted(): boolean { return this.status === 'COMPLETED'; }
  isPending(): boolean { return this.status === 'PENDING'; }

  toJSON() {
    return {
      id: this.id,
      date: this.date,
      affiliateOfferId: this.affiliateOfferId,
      cid: this.raw.cid,
      accountType: this.accountType,
      amount: this.amount,
      amountSource: this.amountSource(),
      currency: this.currency,
      currencyId: this.raw.currencyId,
      rateVndPerUnit: this.rateVndPerUnit(),
      fee: this.fee(),
      transferVnd: this.transferVnd(),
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
