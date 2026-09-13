// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D420/D426/R-M4/D438
// EntityDescriptor for AffiliateOffer AFTER the M2 drop migration.
//
// 🟥 What changed:
//   - 6 legacy account cols dropped (regEmail · regPasswordEnc · kycName ·
//     walletType · walletAddress · registeredAt) — moved to AffiliateNetworkAccount.
//   - `hasRegPassword` + `regPasswordPlain()` removed. Reveal path is now
//     /api/affiliate-accounts/[id]/reveal-password (FOUNDER+ · D104 single home).
//   - No field on AffiliateOffer has encryption ≠ 'none' after M2.
//   - AffiliateNetworkAccount has its own entity descriptor (declared below).
//
// D438 defer window: parentOfferId / refCode / childOffers still live on the
// column list; consumers that read them (analytics · dashboard) continue to
// see 0-row relations post-M2 seed DELETE. Kỳ 4/5 drops those cols.

import { registry } from '../registry';
import { Encryptor } from '../encryptor';
import type { EntityDescriptor, FieldDescriptor } from '../types';

const offerFields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'workspaceId', label: 'Workspace', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'workspaceId' } },
  { key: 'offerName', label: 'Offer name', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'offerName' } },
  { key: 'landingDomain', label: 'Landing domain', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'landingDomain' } },
  { key: 'projectCode', label: 'Project code (auto)', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'projectCode' },
    hint: 'Machine-generated via OfferDomainPrefix registry (D402/D418 · widened per D437).' },
];

// Domain class — no password path anymore, no toJSON secret shielding needed.
export class AffiliateOfferDomain {
  constructor(private raw: Record<string, unknown>) {}

  get id(): number { return this.raw.id as number; }
  get offerName(): string { return this.raw.offerName as string; }
  get landingDomain(): string { return this.raw.landingDomain as string; }

  toJSON() {
    return {
      id: this.id,
      offerName: this.offerName,
      landingDomain: this.landingDomain,
    };
  }
}

export const AffiliateOfferEntity: EntityDescriptor = {
  name: 'AffiliateOffer',
  boundary: 'lkcrm',
  description: 'Affiliate offer — account credentials retired to AffiliateNetworkAccount (K-AFFPROFILE-MODEL M2 · D420/D426).',
  version: '2.0.0',
  fields: offerFields,
  hydrate: (raw) => new AffiliateOfferDomain(raw),
};

registry.register(AffiliateOfferEntity);

// ═══════════════════════════════════════════════════════════════════════════
// AffiliateNetworkAccount entity — 1-1 with the password path (D420/D426).
// passwordEnc is the ONLY encrypted column on this table (D104 single home).
// ═══════════════════════════════════════════════════════════════════════════

const accountFields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'workspaceId', label: 'Workspace', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'workspaceId' } },
  { key: 'profileId', label: 'Profile', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'profileId' } },
  { key: 'networkKey', label: 'Network', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'networkKey' },
    hint: 'Impact · CJ Affiliate · UpPromote · self-hosted · … (per src/lib/affiliate-profile/network-kind.mjs).' },
  { key: 'selfHostedOfferId', label: 'Self-hosted offer', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'selfHostedOfferId' },
    hint: 'NULL for marketplace rows (shared across participations of that profile). NOT NULL = 1-1 self-hosted account per D426.' },
  { key: 'loginEmail', label: 'Login email', category: 'identity', render: 'text', pii: 'personal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'loginEmail' } },
  { key: 'passwordEnc', label: 'Password (encrypted)', category: 'auth', render: 'redact', pii: 'authentication', encryption: 'aes-256-gcm', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'passwordEnc' },
    hint: 'AES-256-GCM ciphertext. Decrypt via Encryptor.decrypt("aes-256-gcm", value). Reveal: FOUNDER+ (D104 · gate /api/affiliate-accounts/[id]/reveal-password).' },
  { key: 'payoutMethod', label: 'Payout method', category: 'meta', render: 'text', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'payoutMethod' } },
  { key: 'payoutDestination', label: 'Payout destination', category: 'meta', render: 'text', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'payoutDestination' } },
  { key: 'approvalStatus', label: 'Approval status', category: 'meta', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'approvalStatus' } },
  { key: 'registeredAt', label: 'Registered at', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'registeredAt' } },
];

export class AffiliateNetworkAccountDomain {
  constructor(private raw: Record<string, unknown>) {}

  get id(): number { return this.raw.id as number; }
  get networkKey(): string { return this.raw.networkKey as string; }
  get hasPassword(): boolean { return !!this.raw.passwordEnc; }

  // 🟥 SENSITIVE — call only in SECURE context (server · after FOUNDER+ gate).
  passwordPlain(): string | null {
    if (!this.raw.passwordEnc) return null;
    return Encryptor.decrypt('aes-256-gcm', String(this.raw.passwordEnc));
  }

  toJSON() {
    return {
      id: this.id,
      networkKey: this.networkKey,
      hasPassword: this.hasPassword,
      loginEmail: this.raw.loginEmail ?? null,
      approvalStatus: this.raw.approvalStatus ?? null,
    };
  }
}

export const AffiliateNetworkAccountEntity: EntityDescriptor = {
  name: 'AffiliateNetworkAccount',
  boundary: 'lkcrm',
  description: 'Affiliate network account (persona × network) — password AES-256-GCM (D104 · single home). Marketplace shared · self-hosted 1-1 per D426.',
  version: '1.0.0',
  fields: accountFields,
  hydrate: (raw) => new AffiliateNetworkAccountDomain(raw),
};

registry.register(AffiliateNetworkAccountEntity);
