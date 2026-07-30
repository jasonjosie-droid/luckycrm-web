// P6 Treasury — CardAssignment entity.
// M:M PrepaidCard ↔ Employee. Replace the "CK1-CK30" flat column pattern in xlsx.

import { registry } from '../registry';
import type { EntityDescriptor, FieldDescriptor } from '../types';

const fields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'cardId', label: 'Thẻ', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'cardId' } },
  { key: 'employeeId', label: 'Nhân viên', category: 'meta', render: 'number', pii: 'personal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'employeeId' } },
  { key: 'assignedAt', label: 'Ngày cấp', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'assignedAt' } },
  { key: 'revokedAt', label: 'Ngày thu hồi', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'revokedAt' } },
  { key: 'note', label: 'Ghi chú', category: 'meta', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'note' } },
];

export class CardAssignment {
  constructor(private raw: Record<string, unknown>) {}
  get id(): number { return this.raw.id as number; }
  get cardId(): number { return this.raw.cardId as number; }
  get employeeId(): number { return this.raw.employeeId as number; }
  get assignedAt(): Date { return new Date(this.raw.assignedAt as string); }

  isActive(): boolean { return this.raw.revokedAt == null; }

  toJSON() {
    return {
      id: this.id,
      cardId: this.cardId,
      employeeId: this.employeeId,
      assignedAt: this.raw.assignedAt,
      revokedAt: this.raw.revokedAt,
      note: this.raw.note,
    };
  }
}

export const CardAssignmentEntity: EntityDescriptor = {
  name: 'CardAssignment',
  boundary: 'lkcrm',
  description: 'M:M PrepaidCard ↔ Employee assignment (replaces CK1-CK30 flat columns).',
  version: '1.0.0',
  fields,
  hydrate: (raw) => new CardAssignment(raw),
  relations: [
    { from: 'cardId', to: { entity: 'PrepaidCard', field: 'id' }, kind: 'refers-to' },
    { from: 'employeeId', to: { entity: 'Employee', field: 'id' }, kind: 'refers-to' },
  ],
};

registry.register(CardAssignmentEntity);
