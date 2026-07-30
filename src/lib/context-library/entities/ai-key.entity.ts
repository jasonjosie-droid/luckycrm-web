// EntityDescriptor cho AiKey — POC của Context Library pattern.
// v0.1.0 (2026-07-30).
//
// Note "OOP hydrate": hydrate() nhận raw row từ Prisma → trả instance domain class
// với methods encapsulate business logic (`isRevoked()`, `preview()`, ...).
// Consumer code KHÔNG được đọc `.keyEnc` trực tiếp — phải qua method `.plainKey()`.

import { registry } from '../registry';
import { Encryptor } from '../encryptor';
import type { EntityDescriptor, FieldDescriptor } from '../types';

const fields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'ownerUserId', label: 'Owner', category: 'identity', render: 'number', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'ownerUserId' } },
  { key: 'provider', label: 'Provider', category: 'identity', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'provider' },
    hint: 'claude | gemini | openai' },
  { key: 'keyEnc', label: 'API Key (encrypted)', category: 'auth', render: 'redact', pii: 'authentication', encryption: 'aes-256-gcm', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'keyEnc' },
    hint: 'Ciphertext at-rest. Decrypt via Encryptor.decrypt("aes-256-gcm", value).' },
  { key: 'label', label: 'Label', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'label' } },
  { key: 'scope', label: 'Scope', category: 'meta', render: 'text', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'scope' },
    hint: 'personal | delegatable' },
  { key: 'lastUsedAt', label: 'Last used', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'lastUsedAt' } },
  { key: 'usageCount', label: 'Usage count', category: 'metrics', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'usageCount' } },
  { key: 'revokedAt', label: 'Revoked', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'revokedAt' } },
];

// Domain class — OOP wrapper for AiKey row.
export class AiKey {
  constructor(private raw: Record<string, unknown>) {}

  get id(): number { return this.raw.id as number; }
  get provider(): 'claude' | 'gemini' | 'openai' { return this.raw.provider as 'claude' | 'gemini' | 'openai'; }
  get label(): string { return this.raw.label as string; }
  get scope(): 'personal' | 'delegatable' { return this.raw.scope as 'personal' | 'delegatable'; }
  get ownerUserId(): number { return this.raw.ownerUserId as number; }

  isRevoked(): boolean {
    return this.raw.revokedAt != null;
  }

  isDelegatable(): boolean {
    return this.scope === 'delegatable' && !this.isRevoked();
  }

  // Business method: expose plain key only via explicit call. Log warning if audit needed.
  plainKey(): string {
    return Encryptor.decrypt('aes-256-gcm', String(this.raw.keyEnc));
  }

  preview(): string {
    return Encryptor.preview('aes-256-gcm', String(this.raw.keyEnc));
  }

  // Serialization for API response — NEVER include keyEnc plain.
  toJSON() {
    return {
      id: this.id,
      provider: this.provider,
      label: this.label,
      scope: this.scope,
      preview: this.preview(),
      lastUsedAt: this.raw.lastUsedAt,
      usageCount: this.raw.usageCount,
      revokedAt: this.raw.revokedAt,
    };
  }
}

export const AiKeyEntity: EntityDescriptor = {
  name: 'AiKey',
  boundary: 'lkcrm',
  description: 'User-scoped AI provider API key (encrypted at rest via AES-256-GCM).',
  version: '1.0.0',
  fields,
  hydrate: (raw) => new AiKey(raw),
};

registry.register(AiKeyEntity);
