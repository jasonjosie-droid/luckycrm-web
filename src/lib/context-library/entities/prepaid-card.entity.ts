// P6 Treasury — PrepaidCard entity.
// Source: xlsx CK Team Sheet 10 (PO) — Thẻ PO / Số thẻ / Hiệu lực / CVC / Ghi chú.
//
// ⚠️ COMPLIANCE WARNING: full card number + CVC là sensitive data:
//   - PCI-DSS chuẩn cấm store CVC sau authorization (bị OneNote/PCI 3.2 điều 3.2.2 cấm).
//   - Nếu team CK cần store để re-use, MARK rõ trong Context Library với encryption tag
//     `aes-256-gcm` — Encryptor Strategy handle. UI phải bọc quyền role-based.
//   - Recommendation: chỉ store last4 + BIN, KHÔNG store full number/CVC unless bắt buộc.
//   - Fallback pattern: nếu cần dùng đủ thẻ, decrypt on-demand + audit log per read.

import { registry } from '../registry';
import { Encryptor } from '../encryptor';
import type { EntityDescriptor, FieldDescriptor } from '../types';

export const CARD_STATUSES = ['ACTIVE', 'EXPIRED', 'BLOCKED', 'LOST'] as const;

const fields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'label', label: 'Nhãn', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'label' },
    hint: 'VD "Thẻ 01", "Thẻ PO-15"' },
  { key: 'bin', label: 'BIN', category: 'identity', render: 'mono', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'bin' },
    hint: 'First 6 digits — non-sensitive per PCI, dùng để identify bank issuer.' },
  { key: 'last4', label: 'Last 4', category: 'identity', render: 'mono', pii: 'financial', encryption: 'pii-mask', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'last4' },
    hint: 'Last 4 digits — non-sensitive display, always mask outside secure context.' },
  { key: 'numberEnc', label: 'Số thẻ đầy đủ', category: 'auth', render: 'redact', pii: 'financial', encryption: 'aes-256-gcm', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'numberEnc' },
    hint: 'Full card number — SENSITIVE. Decrypt via Encryptor + audit log per read.' },
  { key: 'expiry', label: 'Hiệu lực', category: 'meta', render: 'text', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'expiry' },
    hint: 'MM/YY or ISO date' },
  { key: 'cvcEnc', label: 'CVC', category: 'auth', render: 'redact', pii: 'financial', encryption: 'aes-256-gcm', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'cvcEnc' },
    hint: '⚠️ PCI-DSS 3.2.2 CẤM store CVC sau auth. Chỉ enable field này khi user (MASTERMIND) explicit override + compliance sign-off.' },
  { key: 'brand', label: 'Thương hiệu', category: 'meta', render: 'text', pii: 'none', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'brand' } },
  { key: 'status', label: 'Trạng thái', category: 'meta', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'status' } },
  { key: 'note', label: 'Ghi chú', category: 'meta', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'note' } },
];

export class PrepaidCard {
  constructor(private raw: Record<string, unknown>) {}
  get id(): number { return this.raw.id as number; }
  get label(): string { return this.raw.label as string; }
  get status(): string { return this.raw.status as string; }
  get bin(): string | null { return (this.raw.bin as string) || null; }
  get last4(): string | null { return (this.raw.last4 as string) || null; }
  get expiry(): string | null { return (this.raw.expiry as string) || null; }
  get brand(): string | null { return (this.raw.brand as string) || null; }

  isActive(): boolean {
    return this.status === 'ACTIVE' && !this.raw.revokedAt;
  }

  displayMasked(): string {
    // "VISA •••• 1234 · 12/25"
    const parts = [];
    if (this.brand) parts.push(this.brand);
    parts.push(this.last4 ? `•••• ${this.last4}` : '••••');
    if (this.expiry) parts.push(this.expiry);
    return parts.join(' · ');
  }

  // SENSITIVE: only call in secure context (server-side, audit-logged).
  fullNumber(): string | null {
    if (!this.raw.numberEnc) return null;
    return Encryptor.decrypt('aes-256-gcm', String(this.raw.numberEnc));
  }

  cvc(): string | null {
    if (!this.raw.cvcEnc) return null;
    return Encryptor.decrypt('aes-256-gcm', String(this.raw.cvcEnc));
  }

  // Public safe view — never expose plain number/cvc.
  toJSON() {
    return {
      id: this.id,
      label: this.label,
      bin: this.bin,
      last4: this.last4,
      expiry: this.expiry,
      brand: this.brand,
      status: this.status,
      display: this.displayMasked(),
      hasNumber: !!this.raw.numberEnc,
      hasCvc: !!this.raw.cvcEnc,
      note: this.raw.note,
    };
  }
}

export const PrepaidCardEntity: EntityDescriptor = {
  name: 'PrepaidCard',
  boundary: 'lkcrm',
  description: 'Prepaid card registry với sensitive fields encrypted (PO sheet). Full number/CVC via Encryptor only trong secure context.',
  version: '1.0.0',
  fields,
  hydrate: (raw) => new PrepaidCard(raw),
};

registry.register(PrepaidCardEntity);
