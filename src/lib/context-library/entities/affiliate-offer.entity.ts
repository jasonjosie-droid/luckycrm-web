// K7b · V4 · EntityDescriptor cho AffiliateOffer (2026-08-17 · D51·D104).
// Khuôn: `ai-key.entity.ts` + `prepaid-card.entity.ts` — 1 entity Prisma = 1 descriptor,
// khai đủ field bí mật + metadata liên quan.
//
// 🟥 Vì sao phải đăng ký:
//   Không có descriptor thì `fieldsByEncryption('aes-256-gcm')` KHÔNG thấy `regPasswordEnc`
//   ⇒ mọi công cụ xoay khoá / backfill-encrypt-secrets / audit rotation đều bỏ qua bí mật này.
//   Đây đúng họ *"cổng dữ liệu không ai đọc"* (feedback_data_gate_needs_a_writer · 4 ca).
//
// 🟥 Ranh giới:
//   - `regPasswordEnc` là field DUY NHẤT có encryption ≠ 'none' trên bảng này (V4 · D104).
//   - Bản rõ CHỈ đọc ở SERVER, gate FOUNDER+ ở /api/offers/[id]/reveal-password (D51 · M3b).
//   - Domain class KHÔNG expose bản rõ qua `toJSON()` — chỉ `hasRegPassword: bool`.
//     (Khác PrepaidCard.hasCvc — cùng nguyên lý: bit thông tin, không phải bản mã.)
//   - Encryptor sẵn (context-library/encryptor.ts + ai/key-encryptor.ts) tự throw khi thiếu
//     env `LP_AI_KEY_ENC_SECRET` (bài học L21 · seed weak-default). KHÔNG tự viết crypto (RULE-3).

import { registry } from '../registry';
import { Encryptor } from '../encryptor';
import type { EntityDescriptor, FieldDescriptor } from '../types';

const fields: readonly FieldDescriptor[] = [
  { key: 'id', label: 'ID', category: 'meta', render: 'number', pii: 'none', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'id' } },
  { key: 'workspaceId', label: 'Workspace', category: 'meta', render: 'number', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'workspaceId' } },
  { key: 'offerName', label: 'Offer name', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'offerName' } },
  { key: 'landingDomain', label: 'Landing domain', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: false,
    storage: { boundary: 'lkcrm', typedColumn: 'landingDomain' } },
  { key: 'projectCode', label: 'Project code', category: 'identity', render: 'text', pii: 'internal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'projectCode' } },
  // K7b V4 · Khối tài khoản affiliate + mật khẩu — RIÊNG regPasswordEnc mã hoá AES-256-GCM.
  { key: 'regEmail', label: 'Email đăng ký', category: 'identity', render: 'text', pii: 'personal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'regEmail' },
    hint: 'Email đăng ký tài khoản affiliate — PII nhưng không mã hoá (dùng để login trên mạng affiliate).' },
  { key: 'regPasswordEnc', label: 'Mật khẩu (mã hoá)', category: 'auth', render: 'redact', pii: 'authentication', encryption: 'aes-256-gcm', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'regPasswordEnc' },
    hint: 'AES-256-GCM ciphertext. Decrypt: Encryptor.decrypt("aes-256-gcm", value). Xem bản rõ: FOUNDER+ (D51 · gác /api/offers/:id/reveal-password).' },
  { key: 'kycName', label: 'Người KYC', category: 'identity', render: 'text', pii: 'personal', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'kycName' } },
  { key: 'walletType', label: 'Loại ví', category: 'meta', render: 'text', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'walletType' },
    hint: 'Dropdown WALLET_TYPE — nhãn trên hồ sơ offer, KHÁC TreasuryAccount (K9b).' },
  { key: 'walletAddress', label: 'Địa chỉ ví', category: 'meta', render: 'mono', pii: 'financial', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'walletAddress' },
    hint: 'Địa chỉ ví nhận hoa hồng (VD 0x… / TR… / email PayPal). Financial PII nhưng public trên mạng — không mã hoá.' },
  { key: 'registeredAt', label: 'Ngày đăng ký', category: 'meta', render: 'iso-date', pii: 'none', encryption: 'none', nullable: true,
    storage: { boundary: 'lkcrm', typedColumn: 'registeredAt' } },
];

// Domain class — OOP wrapper, KHÔNG expose bản rõ ở toJSON().
export class AffiliateOfferDomain {
  constructor(private raw: Record<string, unknown>) {}

  get id(): number { return this.raw.id as number; }
  get offerName(): string { return this.raw.offerName as string; }
  get landingDomain(): string { return this.raw.landingDomain as string; }
  get hasRegPassword(): boolean { return !!this.raw.regPasswordEnc; }

  // 🟥 SENSITIVE — chỉ gọi trong SECURE context (server, sau khi gate FOUNDER+).
  // Encryptor tự throw khi thiếu env LP_AI_KEY_ENC_SECRET.
  regPasswordPlain(): string | null {
    if (!this.raw.regPasswordEnc) return null;
    return Encryptor.decrypt('aes-256-gcm', String(this.raw.regPasswordEnc));
  }

  // Public safe view — NEVER include regPasswordEnc plain hay bản mã.
  // KHÔNG dùng preview() vì password không nên leak 4 char cuối (khác card last4).
  toJSON() {
    return {
      id: this.id,
      offerName: this.offerName,
      landingDomain: this.landingDomain,
      hasRegPassword: this.hasRegPassword,
    };
  }
}

export const AffiliateOfferEntity: EntityDescriptor = {
  name: 'AffiliateOffer',
  boundary: 'lkcrm',
  description: 'Affiliate offer với khối tài khoản mã hoá (regPasswordEnc · AES-256-GCM · K7b V4 · D51·D104).',
  version: '1.0.0',
  fields,
  hydrate: (raw) => new AffiliateOfferDomain(raw),
};

registry.register(AffiliateOfferEntity);
